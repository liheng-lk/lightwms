from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


DEFAULT_CATEGORIES = [
    '采购', '办公用品', '设备', '耗材', '服务', '维修',
    '交通费', '快递费', '比赛报名费', '会议费', '其他',
]


def seed_categories(apps, schema_editor):
    Category = apps.get_model('invoices', 'InvoiceCategory')
    for index, name in enumerate(DEFAULT_CATEGORIES):
        Category.objects.get_or_create(
            name=name,
            defaults={'sort_order': index, 'is_active': True},
        )


class Migration(migrations.Migration):
    dependencies = [
        ('invoices', '0003_invoice_attachments_announcements'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='InvoiceCategory',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('name', models.CharField(max_length=100, unique=True)),
                ('description', models.CharField(blank=True, default='', max_length=500)),
                ('is_active', models.BooleanField(default=True)),
                ('sort_order', models.PositiveIntegerField(default=0)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('created_by', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='created_invoice_categories', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'db_table': 'invoices_invoicecategory',
                'ordering': ['sort_order', 'name'],
            },
        ),
        migrations.RunPython(seed_categories, migrations.RunPython.noop),
    ]
