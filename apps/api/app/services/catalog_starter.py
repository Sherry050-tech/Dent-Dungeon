"""Common dental treatments with SAMPLE prices (PKR). Clinics must edit them to match their own."""

STARTER_PACK = [
    # code, name, category, sample price, minutes
    ("CHK", "Consultation / check-up", "Preventive", "1000.00", 20),
    ("SCL", "Scaling and polishing", "Preventive", "3000.00", 45),
    ("FLU", "Fluoride application", "Preventive", "1500.00", 15),
    ("SEA", "Fissure sealant", "Preventive", "1500.00", 20),
    ("XR-P", "X-ray (periapical)", "Diagnostics", "500.00", 10),
    ("XR-O", "X-ray (OPG)", "Diagnostics", "2500.00", 15),
    ("FIL", "Filling (composite)", "Restorative", "4000.00", 40),
    ("PUL", "Pulpotomy", "Endodontics", "5000.00", 40),
    ("RCT-A", "Root canal (front tooth)", "Endodontics", "12000.00", 60),
    ("RCT-M", "Root canal (molar)", "Endodontics", "18000.00", 90),
    ("EXT-S", "Extraction (simple)", "Oral surgery", "2500.00", 30),
    ("EXT-X", "Extraction (surgical)", "Oral surgery", "8000.00", 60),
    ("CRN-P", "Crown (porcelain)", "Prosthodontics", "15000.00", 60),
    ("CRN-Z", "Crown (zirconia)", "Prosthodontics", "25000.00", 60),
    ("BRG", "Bridge (per unit)", "Prosthodontics", "15000.00", 60),
    ("DEN-P", "Partial denture", "Prosthodontics", "20000.00", 60),
    ("DEN-C", "Complete denture", "Prosthodontics", "40000.00", 60),
    ("WHT", "Teeth whitening", "Cosmetic", "15000.00", 60),
    ("ORT-C", "Orthodontic consultation", "Orthodontics", "2000.00", 30),
    ("ORT-M", "Braces (metal, full treatment)", "Orthodontics", "100000.00", 60),
    ("IMP", "Dental implant", "Implants", "120000.00", 90),
]