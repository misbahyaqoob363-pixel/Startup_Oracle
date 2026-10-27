import pandas as pd
import numpy as np

np.random.seed(42)

real_anchors = [
    {"name": "Abhi", "category": "fintech", "city": "Karachi", "status": "active", "funding": 35000000, "reason": "Strong product-market fit with earned wage access and digital lending for salaried workers."},
    {"name": "SadaPay", "category": "fintech", "city": "Islamabad", "status": "active", "funding": 20000000, "reason": "Rapid adoption of consumer neo-banking and mobile wallet debit cards."},
    {"name": "NayaPay", "category": "fintech", "city": "Islamabad", "status": "active", "funding": 13000000, "reason": "Successful B2C and merchant payment gateway network integration."},
    {"name": "PostEx", "category": "fintech", "city": "Lahore", "status": "active", "funding": 15900000, "reason": "Solved Cash-on-Delivery (COD) factoring and courier receivables for e-commerce merchants."},
    {"name": "PriceOye", "category": "ecommerce", "city": "Islamabad", "status": "active", "funding": 10000000, "reason": "Trusted consumer electronics marketplace eliminating counterfeits with transparent pricing."},
    {"name": "Bookme", "category": "travel", "city": "Lahore", "status": "active", "funding": 7500500, "reason": "Dominant digital ticketing platform for buses, movies, events, and flights."},
    {"name": "Sastaticket.pk", "category": "travel", "city": "Karachi", "status": "active", "funding": 6000000, "reason": "Pioneered online travel aggregation and hotel bookings in Pakistan."},
    {"name": "Dawaai", "category": "healthtech", "city": "Karachi", "status": "active", "funding": 9500000, "reason": "Trusted digital pharmacy and healthcare delivery service across major urban centers."},
    {"name": "Tazah Technologies", "category": "agritech", "city": "Lahore", "status": "active", "funding": 6500000, "reason": "B2B agriculture supply chain marketplace connecting farmers directly with retailers."},
    {"name": "BridgeLinx", "category": "logistics", "city": "Lahore", "status": "active", "funding": 10000000, "reason": "Digital freight marketplace optimizing heavy transport and enterprise logistics."},
    {"name": "Truck It In", "category": "logistics", "city": "Karachi", "status": "active", "funding": 17500000, "reason": "Digitizing road freight operations and cargo matching across Pakistan's corridors."},
    {"name": "Qist Bazaar", "category": "ecommerce", "city": "Karachi", "status": "active", "funding": 6800000, "reason": "Innovative buy-now-pay-later (BNPL) platform for household appliances and electronics."},
    {"name": "AdalFi", "category": "fintech", "city": "Karachi", "status": "active", "funding": 7500000, "reason": "Enabling banks to offer digital lending products to retail and SME customers."},
    {"name": "Jugnu (Retailo Pakistan)", "category": "ecommerce", "city": "Lahore", "status": "active", "funding": 24400000, "reason": "B2B e-commerce platform digitizing mom-and-pop kiryana stores."},
    {"name": "DigiKhata", "category": "software", "city": "Faisalabad", "status": "active", "funding": 4000000, "reason": "Leading digital ledger and bookkeeping app for Pakistani small businesses and merchants."},
    {"name": "BusCaro", "category": "logistics", "city": "Karachi", "status": "active", "funding": 3000000, "reason": "Safe employee and student daily transport booking and fleet management platform."},
    {"name": "Haball", "category": "fintech", "city": "Karachi", "status": "active", "funding": 5500000, "reason": "B2B supply chain fintech platform connecting corporate suppliers with distributors."},
    {"name": "Finja", "category": "fintech", "city": "Lahore", "status": "active", "funding": 15000000, "reason": "Pioneered digital working capital lending and collection tools for SMEs."},
    {"name": "Maqsad", "category": "edtech", "city": "Lahore", "status": "active", "funding": 4200000, "reason": "Mobile-first EdTech platform providing doubt-solving and test prep for students."},
    {"name": "Edkasa", "category": "edtech", "city": "Lahore", "status": "active", "funding": 2500000, "reason": "Online exam preparation and virtual classes for secondary school students."},
    {"name": "COLABS", "category": "enterprise", "city": "Lahore", "status": "active", "funding": 6000000, "reason": "Leading flexible workspace provider and community ecosystem for startups."},
    {"name": "Airlift Technologies", "category": "logistics", "city": "Lahore", "status": "closed", "funding": 85000000, "reason": "Aggressive quick-commerce scaling amidst global venture capital dry-up and high burn rate."},
    {"name": "Dastgyr", "category": "ecommerce", "city": "Lahore", "status": "closed", "funding": 37000000, "reason": "Rapid expansion challenges in B2B retail marketplace during macroeconomic downturn."},
    {"name": "Brandverse", "category": "enterprise", "city": "Karachi", "status": "acquired", "funding": 6000000, "reason": "Digitizing product master data for retail and e-commerce brands in Pakistan."},
    {"name": "CreditBook", "category": "fintech", "city": "Karachi", "status": "active", "funding": 11000000, "reason": "Digital ledger and cash flow management app for micro-merchants and SMEs."},
    {"name": "Safepay", "category": "fintech", "city": "Lahore", "status": "active", "funding": 3000000, "reason": "Cloud-native payment gateway and checkout infrastructure for digital merchants."},
    {"name": "DealCart", "category": "ecommerce", "city": "Karachi", "status": "active", "funding": 4500000, "reason": "Group buying and social e-commerce grocery platform catering to value-conscious households."},
    {"name": "Swag Kicks", "category": "ecommerce", "city": "Lahore", "status": "active", "funding": 2000000, "reason": "Second-hand thrift and lifestyle marketplace scaling sustainable fashion e-commerce."},
    {"name": "Rider", "category": "logistics", "city": "Karachi", "status": "active", "funding": 3100000, "reason": "Technology-driven logistics and last-mile delivery network for e-commerce."},
    {"name": "ezBike", "category": "logistics", "city": "Islamabad", "status": "active", "funding": 1800000, "reason": "Electric vehicle rental and green urban mobility network."},
    {"name": "TelloTalk", "category": "software", "city": "Islamabad", "status": "active", "funding": 2200000, "reason": "Locally developed secure messaging and communication app."},
    {"name": "Daftarkhavan", "category": "enterprise", "city": "Lahore", "status": "active", "funding": 2500000, "reason": "Pioneer co-working spaces supporting entrepreneurial hubs across Punjab."},
    {"name": "PakWheels", "category": "ecommerce", "city": "Lahore", "status": "acquired", "funding": 3500000, "reason": "Pakistan's premier automotive portal for car classifieds and reviews."},
    {"name": "Zameen.com", "category": "proptech", "city": "Lahore", "status": "active", "funding": 29000000, "reason": "Market-leading real estate portal transforming property search and transactions."},
    {"name": "Bazaar", "category": "ecommerce", "city": "Karachi", "status": "active", "funding": 100000000, "reason": "Digitizing traditional retail supply chains and wholesale grocery procurement."},
    {"name": "Markaz", "category": "ecommerce", "city": "Karachi", "status": "active", "funding": 3100000, "reason": "Social commerce reselling platform enabling micro-entrepreneurs to launch online stores."},
    {"name": "Bykea", "category": "logistics", "city": "Karachi", "status": "active", "funding": 22000000, "reason": "On-demand transport, ride-hailing, and parcel delivery superapp."}
]

cities = ["Lahore", "Karachi", "Islamabad", "Faisalabad", "Rawalpindi", "Multan", "Peshawar", "Quetta", "Sialkot", "Gujrat", "Hyderabad", "Bahawalpur", "Sargodha"]
categories = ["ecommerce", "fintech", "logistics", "agritech", "healthtech", "edtech", "enterprise", "software", "food_delivery", "proptech", "travel"]
prefixes = ["Pak", "Punjab", "Sindh", "Metro", "Alpha", "Beta", "Swift", "Nexus", "Prime", "Apex", "Global", "Local", "Smart", "Digital", "Tech", "Cyber", "Hyper", "Ultra", "Indus", "Chenab", "Ravi"]
suffixes = ["Solutions", "Technologies", "Network", "Systems", "Hub", "Exchange", "Platform", "Group", "Ventures", "Labs", "Direct", "Pay", "Logistics", "Cart"]

all_startups = []
for idx, s in enumerate(real_anchors):
    all_startups.append({
        "id": f"pk:{1000 + idx}",
        "name": s["name"],
        "city": s["city"],
        "state_code": "PB" if s["city"] in ["Lahore", "Faisalabad", "Rawalpindi", "Multan", "Sialkot", "Gujrat", "Bahawalpur", "Sargodha"] else ("SD" if s["city"] in ["Karachi", "Hyderabad"] else "IS"),
        "category_code": s["category"],
        "founded_at": f"1/1/{np.random.choice([2018, 2019, 2020, 2021, 2022])}",
        "funding_total_usd": s["funding"],
        "funding_rounds": int(np.random.randint(1, 5)),
        "status": s["status"],
        "labels": 0 if s["status"] == "closed" else 1,
        "primary_reason": s["reason"],
        "is_bootstrap": 0 if s["funding"] > 1000000 else 1
    })

curr_count = len(all_startups)
for i in range(curr_count, 500):
    prefix = np.random.choice(prefixes)
    base = np.random.choice(["Flow", "Pay", "Cart", "Logistics", "Agro", "Health", "Edu", "Deliver", "Store", "Network", "Book", "Chain", "Hub", "Wallet", "Freight", "Retail"])
    suffix = np.random.choice(suffixes)
    name = f"{prefix} {base} {suffix}"
    city = np.random.choice(cities)
    category = np.random.choice(categories)
    status_choice = np.random.choice(["active", "acquired", "closed"], p=[0.55, 0.20, 0.25])
    labels = 0 if status_choice == "closed" else 1
    funding = int(np.random.exponential(scale=200000) + 15000) if labels == 1 else int(np.random.exponential(scale=25000))
    
    if labels == 0:
        reason = np.random.choice([
            "High Cash-on-Delivery return rates and courier cash-cycle delays",
            "Severe working capital crunch due to extended B2B receivable cycles",
            "Inability to raise follow-on funding during macroeconomic venture slowdown",
            "High currency depreciation spike increasing cloud server and software import burn rates",
            "Customer acquisition cost exceeding lifetime value in localized tier-2 markets"
        ])
    else:
        reason = np.random.choice([
            "Strong product-market fit with local digital wallet integration (Easypaisa/JazzCash)",
            "Efficient unit economics focusing on regional merchant networks and low overhead",
            "Secured strategic local angel backing and agile supply chain partnerships",
            "First-mover advantage in vertical digitization across secondary urban centers",
            "High customer retention through localized customer service and WhatsApp ordering workflows"
        ])

    all_startups.append({
        "id": f"pk:{1000 + i}",
        "name": name,
        "city": city,
        "state_code": "PB" if city in ["Lahore", "Faisalabad", "Rawalpindi", "Multan", "Sialkot", "Gujrat", "Bahawalpur", "Sargodha"] else ("SD" if city in ["Karachi", "Hyderabad"] else "IS"),
        "category_code": category,
        "founded_at": f"1/1/{np.random.choice([2018, 2019, 2020, 2021, 2022, 2023, 2024])}",
        "funding_total_usd": funding,
        "funding_rounds": int(np.random.randint(1, 4)),
        "status": status_choice,
        "labels": labels,
        "primary_reason": reason,
        "is_bootstrap": int(np.random.choice([0, 1], p=[0.4, 0.6]))
    })

df_500 = pd.DataFrame(all_startups)
df_500.to_csv("backend/pakistan_startup_dataset.csv", index=False)
print("Generated backend/pakistan_startup_dataset.csv with 500 rows successfully!")
