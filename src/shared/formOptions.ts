export const CITIES = ["Pune", "Pimpri-Chinchwad", "Other"] as const;

export const COLLECTION_ADDRESSES: Record<string, string> = {
  Pune: "D 1103, Marvel Citrine, Rakshak Nagar, Kharadi, Pune - 411014 (+91 95996 92405), Attention: STROT India",
  "Pimpri-Chinchwad": "D 1103, Marvel Citrine, Rakshak Nagar, Kharadi, Pune - 411014 (+91 95996 92405), Attention: STROT India",
  Other: "D 1103, Marvel Citrine, Rakshak Nagar, Kharadi, Pune - 411014 (+91 95996 92405), Attention: STROT India",
};

export const OFFER_MATERIAL_TYPES = [
  "NCERT / Curriculum Books",
  "Reference Books",
  "JEE Preparation Books",
  "MHT-CET Preparation Books",
  "NEET Preparation Books",
  "BITSAT Preparation Books",
  "Coaching Modules",
  "Question Banks",
  "Practice Material",
  "Test Papers",
  "Other",
] as const;

export const CLASSES_EXAMS = [
  "Class 9",
  "Class 10",
  "Class 11",
  "Class 12",
  "JEE Main",
  "JEE Advanced",
  "MHT-CET",
  "NEET",
  "BITSAT",
  "Other",
] as const;

export const SUBJECTS = [
  "Physics",
  "Chemistry",
  "Mathematics",
  "Biology",
  "Mixed / Multiple Subjects",
  "Other",
] as const;

export const QUANTITY_RANGES = ["1-5", "6-10", "11-20", "20+"] as const;

export const CONDITIONS = ["Like New", "Good", "Used but Fully Usable"] as const;

export const CURRENT_CLASSES = [
  "Class 9",
  "Class 10",
  "Class 11",
  "Class 12",
  "Completed Class 12 / Drop Year",
  "Other",
] as const;

export const STREAMS = ["PCM", "PCB", "PCMB", "Not Applicable", "Other"] as const;

export const PREPARING_FOR = [
  "School / Board Examination",
  "JEE Main",
  "JEE Advanced",
  "MHT-CET",
  "NEET",
  "BITSAT",
  "Other",
] as const;

export const REQUEST_MATERIAL_TYPES = [
  "NCERT / Curriculum Books",
  "Reference Books",
  "Coaching Modules",
  "Question Banks",
  "Practice Books",
  "Test Papers",
  "Any Useful Material",
  "Other",
] as const;

export const SCHOOL_BOARDS = ["SSC (State Board)", "CBSE", "ICSE", "IB", "Other"] as const;

export const SCHOOL_CLASS_RANGES = [
  "Up to Class 8",
  "Up to Class 10",
  "Up to Class 12",
  "Class 11-12 Only",
  "Other",
] as const;

export const SCHOOL_PARTICIPATION_TYPES = [
  "Identify Student Resource Requirements",
  "Submit Requests for Students",
  "Act as Verification Contact",
  "Coordinate Resource Handovers",
  "Host a Resource Collection Day",
  "Help with Community Outreach",
  "Other",
] as const;

export const VOLUNTEER_CONTRIBUTION_AREAS = [
  "School Outreach",
  "Donor Outreach",
  "Housing Society Outreach",
  "Coaching Student / Alumni Outreach",
  "Book Verification",
  "Resource Matching",
  "Collection Day Support",
  "Local Transport Support",
  "Data Management",
  "Communications",
  "Design",
  "Technology",
  "Other",
] as const;

export const VOLUNTEER_AVAILABILITY = [
  "Occasionally",
  "2-4 hours per month",
  "4-8 hours per month",
  "More than 8 hours per month",
  "Event-based support only",
] as const;

export const CONSENT_TEXT_VERSION = "v1-2026-07-11";
