"""Administrator-published reimbursement guidance announcements."""
import os
import uuid
from pathlib import Path

from django.conf import settings
from django.db import transaction
from django.http import FileResponse, Http404
from rest_framework import status
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.permissions import IsSuperAdmin
from .models import InvoiceAnnouncement


ALLOWED_IMAGE_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.webp'}
MAX_IMAGE_SIZE = 10 * 1024 * 1024


def _announcement_data(obj):
    return {
        'id': obj.id,
        'title': obj.title,
        'content': obj.content,
        'image': obj.image,
        'image_url': f'/api/wms/private-media/announcements/{obj.image.split("/")[-1]}' if obj.image else '',
        'is_pinned': obj.is_pinned,
        'created_by': obj.created_by.username,
        'created_at': obj.created_at.isoformat(),
        'updated_at': obj.updated_at.isoformat(),
    }


def _save_announcement_image(upload):
    ext = Path(upload.name or '').suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise ValueError('公告图片仅支持 JPG、PNG、WEBP')
    if upload.size > MAX_IMAGE_SIZE:
        raise ValueError('公告图片不能超过 10MB')
    folder = Path('announcements') / 'images'
    target_dir = Path(settings.MEDIA_ROOT) / folder
    target_dir.mkdir(parents=True, exist_ok=True)
    filename = f'{uuid.uuid4().hex}{ext}'
    relative = (folder / filename).as_posix()
    with (Path(settings.MEDIA_ROOT) / relative).open('wb') as output:
        for chunk in upload.chunks():
            output.write(chunk)
    return relative


class InvoiceAnnouncementListCreateView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request):
        queryset = InvoiceAnnouncement.objects.filter(is_active=True).select_related('created_by')
        return Response([_announcement_data(item) for item in queryset])

    def post(self, request):
        if not IsSuperAdmin().has_permission(request, self):
            return Response({'message': '仅超级管理员可以发布公告'}, status=status.HTTP_403_FORBIDDEN)
        title = str(request.data.get('title', '')).strip()
        content = str(request.data.get('content', '')).strip()
        if not title or not content:
            return Response({'message': '公告标题和内容不能为空'}, status=status.HTTP_400_BAD_REQUEST)
        image_path = ''
        image = request.FILES.get('image')
        try:
            if image:
                image_path = _save_announcement_image(image)
            announcement = InvoiceAnnouncement.objects.create(
                title=title,
                content=content,
                image=image_path,
                image_original_filename=image.name[:255] if image else '',
                is_pinned=str(request.data.get('is_pinned', 'false')).lower() in ('true', '1', 'yes'),
                created_by=request.user,
            )
        except ValueError as exc:
            return Response({'message': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(_announcement_data(announcement), status=status.HTTP_201_CREATED)


class InvoiceAnnouncementDetailView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def patch(self, request, pk):
        if not IsSuperAdmin().has_permission(request, self):
            return Response({'message': '仅超级管理员可以修改公告'}, status=status.HTTP_403_FORBIDDEN)
        try:
            announcement = InvoiceAnnouncement.objects.get(pk=pk, is_active=True)
        except InvoiceAnnouncement.DoesNotExist:
            raise Http404
        title = str(request.data.get('title', announcement.title)).strip()
        content = str(request.data.get('content', announcement.content)).strip()
        if not title or not content:
            return Response({'message': '公告标题和内容不能为空'}, status=status.HTTP_400_BAD_REQUEST)
        new_path = ''
        image = request.FILES.get('image')
        if image:
            try:
                new_path = _save_announcement_image(image)
            except ValueError as exc:
                return Response({'message': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        announcement.title = title
        announcement.content = content
        announcement.is_pinned = str(request.data.get('is_pinned', announcement.is_pinned)).lower() in ('true', '1', 'yes')
        if new_path:
            announcement.image = new_path
            announcement.image_original_filename = image.name[:255]
        announcement.save()
        return Response(_announcement_data(announcement))

    def delete(self, request, pk):
        if not IsSuperAdmin().has_permission(request, self):
            return Response({'message': '仅超级管理员可以撤回公告'}, status=status.HTTP_403_FORBIDDEN)
        try:
            announcement = InvoiceAnnouncement.objects.get(pk=pk)
        except InvoiceAnnouncement.DoesNotExist:
            raise Http404
        announcement.is_active = False
        announcement.save(update_fields=['is_active', 'updated_at'])
        return Response(status=status.HTTP_204_NO_CONTENT)


class PrivateAnnouncementImageView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, filename):
        if '/' in filename or '\\\\' in filename or filename in ('.', '..'):
            raise Http404
        try:
            announcement = InvoiceAnnouncement.objects.get(
                image__endswith=f'/images/{filename}', is_active=True
            )
        except InvoiceAnnouncement.DoesNotExist:
            raise Http404
        path = Path(settings.MEDIA_ROOT) / announcement.image
        if not path.is_file():
            raise Http404
        content_type = 'image/png' if path.suffix.lower() == '.png' else 'image/webp' if path.suffix.lower() == '.webp' else 'image/jpeg'
        response = FileResponse(path.open('rb'), content_type=content_type)
        response['Cache-Control'] = 'private, no-store'
        response['X-Content-Type-Options'] = 'nosniff'
        return response
