"""
Serializers for user authentication and management.
"""
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import User, UserRole, InviteCode, InviteCodeStatus, UserSecurityQuestion


def validate_account_password(value: str) -> str:
    """Apply Django's configured password validators consistently."""
    try:
        validate_password(value)
    except DjangoValidationError as exc:
        raise serializers.ValidationError(list(exc.messages))
    return value


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Custom token serializer to add additional claims."""

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token['username'] = user.username
        token['role'] = getattr(user, 'role', None)
        return token


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True)


class TokenResponseSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField()


class RefreshTokenSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'phone', 'department', 'role',
            'is_active', 'must_change_password', 'created_at', 'updated_at',
            'last_login',
        ]
        read_only_fields = fields


class UserMeSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'phone', 'department', 'role',
            'is_active', 'must_change_password', 'created_at', 'updated_at',
            'last_login',
        ]
        read_only_fields = fields


class InviteCodeSerializer(serializers.ModelSerializer):
    status = serializers.CharField(read_only=True)
    remaining_uses = serializers.IntegerField(read_only=True)
    created_by_username = serializers.CharField(
        source='created_by.username', read_only=True, allow_null=True
    )

    class Meta:
        model = InviteCode
        fields = [
            'id', 'code', 'max_uses', 'current_uses', 'remaining_uses',
            'default_role', 'expires_at', 'is_active', 'status', 'created_by',
            'created_by_username', 'created_at', 'updated_at',
        ]
        read_only_fields = [
            'id', 'code', 'current_uses', 'remaining_uses', 'status',
            'created_by', 'created_by_username', 'created_at', 'updated_at',
        ]


class InviteCodeCreateSerializer(serializers.Serializer):
    max_uses = serializers.IntegerField(min_value=1, default=1)
    default_role = serializers.ChoiceField(
        choices=UserRole.choices,
        default=UserRole.READ_ONLY_USER,
    )
    expires_at = serializers.DateTimeField(required=False, allow_null=True)
    is_active = serializers.BooleanField(default=True)


class InviteCodeUpdateSerializer(serializers.Serializer):
    max_uses = serializers.IntegerField(min_value=1, required=False)
    default_role = serializers.ChoiceField(choices=UserRole.choices, required=False)
    expires_at = serializers.DateTimeField(required=False, allow_null=True)
    is_active = serializers.BooleanField(required=False)

    def validate_max_uses(self, value):
        invite_code = self.instance
        if invite_code is not None and value < invite_code.current_uses:
            raise serializers.ValidationError(
                'max_uses cannot be lower than the number of times already used.'
            )
        return value


class WechatAuthorizeResponseSerializer(serializers.Serializer):
    authorize_url = serializers.URLField()


class WechatCallbackSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=200)
    state = serializers.CharField(max_length=100)


class WechatCallbackResponseSerializer(serializers.Serializer):
    session_id = serializers.CharField()
    nickname = serializers.CharField()


class RegisterSerializer(serializers.Serializer):
    wechat_session_id = serializers.CharField(max_length=64)
    invite_code = serializers.CharField(max_length=20)
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, min_length=8, validators=[validate_account_password])
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    department = serializers.CharField(max_length=100, required=False, allow_blank=True)

    def validate_username(self, value):
        if not value.isalnum() and '_' not in value:
            raise serializers.ValidationError(
                'Username can only contain letters, numbers, and underscores.'
            )
        return value


class SimpleRegisterSerializer(serializers.Serializer):
    invite_code = serializers.CharField(max_length=20)
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, min_length=8, validators=[validate_account_password])
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    department = serializers.CharField(max_length=100, required=False, allow_blank=True)

    def validate_username(self, value):
        import re
        if not re.match(r'^[\w\u4e00-\u9fa5]+$', value):
            raise serializers.ValidationError(
                'Username can only contain letters, numbers, underscores, and Chinese characters.'
            )
        return value


class RegisterResponseSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    username = serializers.CharField()
    role = serializers.CharField()
    message = serializers.CharField()


class UserListSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'phone', 'department', 'role',
            'is_active', 'must_change_password', 'created_at', 'updated_at',
            'last_login',
        ]
        read_only_fields = fields


class UserDisableResponseSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    username = serializers.CharField()
    is_active = serializers.BooleanField()
    message = serializers.CharField()


class UserResetPasswordResponseSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    username = serializers.CharField()
    temporary_password = serializers.CharField()
    must_change_password = serializers.BooleanField()
    message = serializers.CharField()


class UserCreateSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, min_length=8, validators=[validate_account_password])
    role = serializers.ChoiceField(choices=UserRole.choices, default=UserRole.READ_ONLY_USER)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    department = serializers.CharField(max_length=100, required=False, allow_blank=True)

    def validate_username(self, value):
        import re
        if not re.match(r'^[\w\u4e00-\u9fa5]+$', value):
            raise serializers.ValidationError(
                'Username can only contain letters, numbers, underscores, and Chinese characters.'
            )
        return value


class UserCreateResponseSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    username = serializers.CharField()
    role = serializers.CharField()
    message = serializers.CharField()


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8, validators=[validate_account_password])


class SecurityQuestionItemSerializer(serializers.Serializer):
    question = serializers.CharField(max_length=200, trim_whitespace=True)
    answer = serializers.CharField(max_length=100, write_only=True, trim_whitespace=True)


class SecurityQuestionsUpdateSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    questions = SecurityQuestionItemSerializer(many=True, min_length=3, max_length=3)

    def validate_questions(self, value):
        normalized = [item['question'].casefold() for item in value]
        if len(set(normalized)) != 3:
            raise serializers.ValidationError('三个密保问题不能重复')
        if any(not item['answer'].strip() for item in value):
            raise serializers.ValidationError('每个密保问题都必须设置答案')
        return value


class RecoveryQuestionsLookupSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150, trim_whitespace=True)


class RecoveryAnswerSerializer(serializers.Serializer):
    question_id = serializers.IntegerField(min_value=1)
    answer = serializers.CharField(max_length=100, trim_whitespace=True)


class SecurityQuestionPasswordResetSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150, trim_whitespace=True)
    answers = RecoveryAnswerSerializer(many=True, min_length=3, max_length=3)
    new_password = serializers.CharField(
        write_only=True, min_length=8, validators=[validate_account_password]
    )

    def validate_answers(self, value):
        ids = [item['question_id'] for item in value]
        if len(set(ids)) != 3:
            raise serializers.ValidationError('密保问题不能重复')
        return value


class AdminSetPasswordSerializer(serializers.Serializer):
    new_password = serializers.CharField(write_only=True, min_length=8, validators=[validate_account_password])


class UserUpdateRoleSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=UserRole.choices)
