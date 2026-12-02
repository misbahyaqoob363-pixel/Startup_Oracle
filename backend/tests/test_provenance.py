# backend/tests/test_provenance.py
import pytest
from app.routes.rag import get_similar_startups, StartupQueryRequest
from app.routes.predict import verify_competitor_entity

test_cases = [
    (
        "Web and WhatsApp-based platform matching students with verified tutors with trial session support",
        "Education",
        "Pakistan",
        [{"name": "Nearpeer"}, {"name": "TutorDirect Islamabad"}, {"name": "SuperProf"}]
    ),
    (
        "Citrus and potato cold-storage supply chain logistics aggregator connecting orchards to wholesale mandis",
        "Agriculture",
        "Pakistan",
        [{"name": "Tani (Farmdar)"}, {"name": "MandiDirect Sargodha"}, {"name": "AgriLogistics"}]
    ),
    (
        "Outpatient clinic appointment booking and waiting room queue management for private doctors",
        "Health & Medical",
        "Pakistan",
        [{"name": "Marham"}, {"name": "ClinicQueue Rawalpindi"}, {"name": "MediDoctor"}]
    ),
    (
        "On-demand doorstep dry recyclable scrap and cardboard collection connecting households with paper mills",
        "Energy & Cleantech",
        "Pakistan",
        [{"name": "ScrapSathi"}, {"name": "KabadiApp"}, {"name": "RecycleBale Lahore"}]
    ),
    (
        "Automated invoicing and payment reminders app for freelance designers and digital marketing agencies",
        "Fintech & Finance",
        "Pakistan",
        [{"name": "CreditBook"}, {"name": "DukaanKhata Karachi"}, {"name": "InvoiceMaker"}]
    )
]

@pytest.mark.asyncio
async def test_provenance_and_competitor_verification():
    print("\n" + "=" * 80)
    print("PROVENANCE & COMPETITOR VERIFICATION TEST RESULTS")
    print("=" * 80)

    for pitch, industry, loc, raw_comps in test_cases:
        rag_res = get_similar_startups(StartupQueryRequest(pitch=pitch, detected_industry=industry, country=loc))
        ev = rag_res["dataset_evidence"]

        comp_statuses = []
        for c in raw_comps:
            verified_c = await verify_competitor_entity(c, loc)
            comp_statuses.append(f"{verified_c.name} -> [{verified_c.verification_status}]")

        print(f"\nIDEA: {pitch[:60]}... [{industry}]")
        print(f"  • Verified Peers in Dataset: {ev['verified_peers_count']}")
        print(f"  • Unverified/Synthetic Peers: {ev['unverified_peers_count']}")
        print(f"  • p0 (Verified Survival Rate): {ev['industry_success_rate']}")
        print(f"  • Confidence Rating: {ev['confidence_rating']}")
        print(f"  • Competitor Checks: {' | '.join(comp_statuses)}")

        # Assertions
        assert ev["verified_peers_count"] > 0
        assert 0.0 <= ev["industry_success_rate"] <= 1.0
        assert len(comp_statuses) == len(raw_comps)

    print("\n" + "=" * 80)