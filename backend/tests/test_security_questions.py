"""Tests for user-managed security questions and self-service password recovery."""
import pytest
from rest_framework.test import APIClient

from apps.users.models import User, UserRole, UserSecurityQuestion


@pytest.fixture
def account():
    return User.objects.create_user(
        username='recovery_person',
        password='OriginalPass123!',
        role=UserRole.READ_ONLY_USER,
    )


@pytest.fixture
def client():
    return APIClient()


@pytest.mark.django_db
class TestSecurityQuestionManagement:
    def test_user_can_configure_three_hashed_questions(self, client, account):
        client.force_authenticate(user=account)
        response = client.put(
            '/api/v1/users/me/security-questions/',
            {
                'current_password': 'OriginalPass123!',
                'questions': [
                    {'question': '我小学的学校叫什么？', 'answer': '青松小学'},
                    {'question': '我的第一只宠物叫什么？', 'answer': '小白'},
                    {'question': '我最喜欢的城市？', 'answer': '杭州'},
                ],
            },
            format='json',
        )
        assert response.status_code == 200
        stored = list(UserSecurityQuestion.objects.filter(user=account).order_by('position'))
        assert len(stored) == 3
        assert all('青松小学' not in item.answer_hash and '小白' not in item.answer_hash for item in stored)
        assert stored[0].answer_hash != '青松小学'

    def test_wrong_current_password_cannot_change_questions(self, client, account):
        client.force_authenticate(user=account)
        response = client.put(
            '/api/v1/users/me/security-questions/',
            {
                'current_password': 'WrongPassword123!',
                'questions': [
                    {'question': '问题一', 'answer': '答案一'},
                    {'question': '问题二', 'answer': '答案二'},
                    {'question': '问题三', 'answer': '答案三'},
                ],
            },
            format='json',
        )
        assert response.status_code == 400
        assert UserSecurityQuestion.objects.filter(user=account).count() == 0

    def test_recovery_questions_do_not_expose_answer_hashes(self, client, account):
        UserSecurityQuestion.objects.create(
            user=account, question='我小学的学校叫什么？',
            answer_hash='hashed-answer-1', position=1,
        )
        UserSecurityQuestion.objects.create(
            user=account, question='我的第一只宠物叫什么？',
            answer_hash='hashed-answer-2', position=2,
        )
        UserSecurityQuestion.objects.create(
            user=account, question='我最喜欢的城市？',
            answer_hash='hashed-answer-3', position=3,
        )
        response = client.post(
            '/api/v1/auth/recovery/questions/',
            {'username': account.username},
            format='json',
        )
        assert response.status_code == 200
        assert response.data['configured'] is True
        assert len(response.data['questions']) == 3
        assert 'answer_hash' not in str(response.data)

    def test_correct_answers_reset_password_and_invalidate_sessions(self, client, account):
        questions = [
            ('我小学的学校叫什么？', '青松小学'),
            ('我的第一只宠物叫什么？', '小白'),
            ('我最喜欢的城市？', '杭州'),
        ]
        for position, (question, answer) in enumerate(questions, start=1):
            from django.contrib.auth.hashers import make_password
            UserSecurityQuestion.objects.create(
                user=account, question=question,
                answer_hash=make_password(answer.strip().casefold()), position=position,
            )

        ids = list(UserSecurityQuestion.objects.filter(user=account).order_by('position').values_list('id', flat=True))
        response = client.post(
            '/api/v1/auth/recovery/reset/',
            {
                'username': account.username,
                'answers': [
                    {'question_id': ids[0], 'answer': ' 青松小学 '},
                    {'question_id': ids[1], 'answer': '小白'},
                    {'question_id': ids[2], 'answer': '杭州'},
                ],
                'new_password': 'RecoveredPass789!',
            },
            format='json',
        )
        assert response.status_code == 200
        account.refresh_from_db()
        assert account.check_password('RecoveredPass789!')
        assert account.must_change_password is False
        assert account.tokens_invalid_before is not None

    def test_wrong_answer_cannot_reset_password(self, client, account):
        from django.contrib.auth.hashers import make_password
        questions = [
            ('问题一', '答案一'),
            ('问题二', '答案二'),
            ('问题三', '答案三'),
        ]
        for position, (question, answer) in enumerate(questions, start=1):
            UserSecurityQuestion.objects.create(
                user=account, question=question,
                answer_hash=make_password(answer), position=position,
            )
        ids = list(UserSecurityQuestion.objects.filter(user=account).order_by('position').values_list('id', flat=True))
        response = client.post(
            '/api/v1/auth/recovery/reset/',
            {
                'username': account.username,
                'answers': [
                    {'question_id': ids[0], 'answer': '答案一'},
                    {'question_id': ids[1], 'answer': '错误答案'},
                    {'question_id': ids[2], 'answer': '答案三'},
                ],
                'new_password': 'RecoveredPass789!',
            },
            format='json',
        )
        assert response.status_code == 400
        account.refresh_from_db()
        assert account.check_password('OriginalPass123!')
