import datetime
from django.db import migrations


FAQS = (
    (
        "How do I submit a report?",
        "Open Report an issue, choose the service category, add a short title, describe the issue, enter its approximate area, and optionally add a photo and map location. No citizen account is required.",
        ["how do i report", "how do i submit", "report an issue", "submit a report"],
    ),
    (
        "Which service categories can I report?",
        "CivicShield accepts reports about electricity, water supply, network and telecommunications, and construction and public infrastructure.",
        ["service categories", "what can i report", "electricity", "water supply", "telecommunications", "infrastructure"],
    ),
    (
        "How do I track a report?",
        "Use Track a report and enter both the Report ID and tracking code. The tracking code is shown only once when the report is submitted, so keep it private.",
        ["how do i track", "track a report", "tracking code", "report id"],
    ),
    (
        "When is a report resolved?",
        "A service provider must submit a completion summary and supporting evidence. The City Administrator reviews and approves the work before the report becomes resolved.",
        ["when is a report resolved", "resolution approval", "completion evidence", "who approves"],
    ),
    (
        "What information is public?",
        "Citizens tracking a report see its public status and timeline, not internal notes or staff information. Reviewed issues may appear on the public issues page; exact map coordinates are rounded and administrators can hide sensitive photos or locations.",
        ["who can see", "privacy", "public information", "internal notes", "hide location"],
    ),
    (
        "Can I rate the completed work?",
        "After the City Administrator approves a resolution, open Track a report and submit one satisfaction rating from 1 to 5. You may include an optional comment.",
        ["rate the work", "give feedback", "satisfaction rating", "citizen feedback"],
    ),
    (
        "Can I recover a lost tracking code?",
        "The tracking code cannot be recovered because CivicShield does not store it in readable form or collect citizen contact details. If needed, submit a new report.",
        ["lost tracking code", "forgot tracking code", "recover tracking code"],
    ),
)


def create_faqs(apps, schema_editor):
    KnowledgeSource = apps.get_model("reports", "KnowledgeSource")
    for question, answer, keywords in FAQS:
        KnowledgeSource.objects.using(schema_editor.connection.alias).get_or_create(
            question=question,
            defaults={
                "answer": answer,
                "keywords": keywords,
                "source_name": "CivicShield User Guide",
                "owner": "CivicShield Project Team",
                "approved": True,
                "reviewed_at": datetime.date(2026, 12, 3),
                "is_active": True,
            },
        )


class Migration(migrations.Migration):

    dependencies = [
        ("reports", "0004_seed_service_categories"),
    ]

    operations = [
        migrations.RunPython(create_faqs, migrations.RunPython.noop),
    ]
