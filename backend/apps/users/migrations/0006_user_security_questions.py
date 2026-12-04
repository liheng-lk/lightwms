# Generated for user-configured password recovery questions.
from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [
        ('users', '0005_oauth_state_and_identity_constraints'),
    ]

    operations = [
        migrations.CreateModel(
            name='UserSecurityQuestion',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('question', models.CharField(max_length=200)),
                ('answer_hash', models.CharField(max_length=128)),
                ('position', models.PositiveSmallIntegerField()),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('user', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='security_questions', to=settings.AUTH_USER_MODEL)),
            ],
            options={'db_table': 'users_securityquestion', 'ordering': ['position']},
        ),
        migrations.AddConstraint(
            model_name='usersecurityquestion',
            constraint=models.UniqueConstraint(fields=('user', 'position'), name='uq_security_question_user_position'),
        ),
    ]
