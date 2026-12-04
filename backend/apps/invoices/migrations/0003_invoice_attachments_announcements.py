# Supporting invoice files and administrator guidance posts.
from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [
        ('invoices', '0002_add_project_field'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='InvoiceAttachment',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('file', models.CharField(max_length=500)),
                ('original_filename', models.CharField(max_length=255)),
                ('attachment_type', models.CharField(blank=True, default='', max_length=100)),
                ('sequence', models.PositiveIntegerField(default=1)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('created_by', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='uploaded_invoice_attachments', to=settings.AUTH_USER_MODEL)),
                ('invoice', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='attachments', to='invoices.invoice')),
            ],
            options={
                'db_table': 'invoices_invoiceattachment',
                'ordering': ['invoice_id', 'sequence', 'id'],
            },
        ),
        migrations.AddConstraint(
            model_name='invoiceattachment',
            constraint=models.UniqueConstraint(fields=('invoice', 'sequence'), name='uq_invoice_attachment_sequence'),
        ),
        migrations.CreateModel(
            name='InvoiceAnnouncement',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('title', models.CharField(max_length=200)),
                ('content', models.TextField()),
                ('image', models.CharField(blank=True, default='', max_length=500)),
                ('image_original_filename', models.CharField(blank=True, default='', max_length=255)),
                ('is_pinned', models.BooleanField(default=False)),
                ('is_active', models.BooleanField(default=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('created_by', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='invoice_announcements', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'db_table': 'invoices_invoiceannouncement',
                'ordering': ['-is_pinned', '-created_at'],
            },
        ),
    ]
