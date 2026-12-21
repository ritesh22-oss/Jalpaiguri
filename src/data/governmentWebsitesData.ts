import { OfficialGovWebsite } from '../types/government';

export const VERIFIED_OFFICIAL_WEBSITES: OfficialGovWebsite[] = [
  // National & Discovery
  {
    id: 'web-india-gov',
    name: 'National Portal of India',
    domain: 'india.gov.in',
    url: 'https://www.india.gov.in',
    level: 'Central Government',
    category: 'General & Citizen Portals',
    description: 'Single-window national gateway to Government of India ministries, forms, and citizen services.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-myscheme',
    name: 'myScheme Portal',
    domain: 'myscheme.gov.in',
    url: 'https://www.myscheme.gov.in',
    level: 'Central Government',
    category: 'Schemes & Eligibility',
    description: 'National platform to discover Central and State government schemes based on eligibility.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-digilocker',
    name: 'DigiLocker',
    domain: 'digilocker.gov.in',
    url: 'https://www.digilocker.gov.in',
    level: 'Central Government',
    category: 'Documents & Identity',
    description: 'Digital wallet for authentic government-issued documents (Aadhaar, DL, RC, CBSE, degrees).',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-umang',
    name: 'UMANG Portal',
    domain: 'umang.gov.in',
    url: 'https://web.umang.gov.in',
    level: 'Central Government',
    category: 'General & Citizen Portals',
    description: 'Unified Mobile Application for New-age Governance offering Central and State services.',
    status: 'verified',
    lastVerified: '2026-12'
  },

  // West Bengal & Jalpaiguri
  {
    id: 'web-wb-gov',
    name: 'Egiye Bangla — West Bengal Portal',
    domain: 'wb.gov.in',
    url: 'https://wb.gov.in',
    level: 'West Bengal Government',
    category: 'General & Citizen Portals',
    description: 'Official portal of the Government of West Bengal with department links and notices.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-jalpaiguri-dist',
    name: 'Jalpaiguri District Administration',
    domain: 'jalpaiguri.gov.in',
    url: 'https://jalpaiguri.gov.in',
    level: 'Jalpaiguri District',
    category: 'District & Municipal',
    description: 'Official Jalpaiguri District portal for tenders, recruitment notices, forms, and helpline info.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-jalpaiguri-muni',
    name: 'Jalpaiguri Municipality',
    domain: 'jalpaigurimunicipality.org',
    url: 'https://jalpaigurimunicipality.org',
    level: 'Municipal',
    category: 'District & Municipal',
    description: 'Municipal services for Jalpaiguri Town — holding tax, trade licence, water, and notices.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-bsk',
    name: 'Bangla Sahayata Kendra (BSK)',
    domain: 'bsk.wb.gov.in',
    url: 'https://bsk.wb.gov.in',
    level: 'West Bengal Government',
    category: 'General & Citizen Portals',
    description: 'Locate free West Bengal citizen facilitation kiosks for scheme and certificate submissions.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-edistrict',
    name: 'West Bengal e-District',
    domain: 'edistrict.wb.gov.in',
    url: 'https://edistrict.wb.gov.in',
    level: 'West Bengal Government',
    category: 'Documents & Identity',
    description: 'Apply online for Income, Domicile, Legal Heir, and other statutory certificates in WB.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-caste-wb',
    name: 'WB Caste Certificate Portal',
    domain: 'castcertificatewb.gov.in',
    url: 'https://castcertificatewb.gov.in',
    level: 'West Bengal Government',
    category: 'Documents & Identity',
    description: 'Apply and track SC, ST, and OBC caste certificates under BCW Department, WB.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-banglarbhumi',
    name: 'BanglarBhumi (Land Records)',
    domain: 'banglarbhumi.gov.in',
    url: 'https://banglarbhumi.gov.in',
    level: 'West Bengal Government',
    category: 'Land & Property',
    description: 'Khatian/Plot info, e-Mutation, conversion, and certified RoR copies in West Bengal.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-food-wb',
    name: 'WB Food & Supplies (Khadya Sathi)',
    domain: 'food.wb.gov.in',
    url: 'https://food.wb.gov.in',
    level: 'West Bengal Government',
    category: 'Food & Ration',
    description: 'Digital Ration Card applications, e-KYC, corrections, and e-Ration Card downloads.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-janma-mrityu',
    name: 'Janma-Mrityu Tathya WB',
    domain: 'janma-mrityutathya.wb.gov.in',
    url: 'https://janma-mrityutathya.wb.gov.in',
    level: 'West Bengal Government',
    category: 'Documents & Identity',
    description: 'Birth and Death registration, verification, and digitally signed certificate downloads.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-silpa-sathi',
    name: 'Silpa Sathi (WB Trade & Business)',
    domain: 'silpasathi.wb.gov.in',
    url: 'https://silpasathi.wb.gov.in',
    level: 'West Bengal Government',
    category: 'Business & Tax',
    description: 'Single-window West Bengal portal for Trade Licence (CE) and industrial approvals.',
    status: 'verified',
    lastVerified: '2026-12'
  },

  // Welfare, Youth & Schemes
  {
    id: 'web-bharsha',
    name: 'BHARSHA Youth Support Portal',
    domain: 'bharsha.wb.gov.in',
    url: 'https://bharsha.wb.gov.in',
    level: 'West Bengal Government',
    category: 'Employment & Youth',
    description: 'Official WB portal replacing Yuva Sathi for youth financial assistance (active from Jan 1, 2027).',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-lakshmir-bhandar',
    name: 'Lakshmir Bhandar Portal',
    domain: 'socialsecurity.wb.gov.in',
    url: 'https://socialsecurity.wb.gov.in',
    level: 'West Bengal Government',
    category: 'Women & Child Welfare',
    description: 'Status check and official portal for WB Lakshmir Bhandar women’s monthly financial assistance.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-kanyashree',
    name: 'Kanyashree Prakalpa',
    domain: 'wbkanyashree.gov.in',
    url: 'https://wbkanyashree.gov.in',
    level: 'West Bengal Government',
    category: 'Women & Child Welfare',
    description: 'Official Kanyashree scholarship/grant tracking for adolescent girls in West Bengal.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-rupashree',
    name: 'Rupashree Prakalpa',
    domain: 'wbrupashree.gov.in',
    url: 'https://wbrupashree.gov.in',
    level: 'West Bengal Government',
    category: 'Women & Child Welfare',
    description: 'West Bengal marriage assistance grant portal for economically stressed families.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-sabooj-sathi',
    name: 'Sabooj Sathi',
    domain: 'wbsaboojsathi.gov.in',
    url: 'https://wbsaboojsathi.gov.in',
    level: 'West Bengal Government',
    category: 'Education & Scholarships',
    description: 'Bicycle distribution scheme tracking for Classes IX–XII students in West Bengal.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-jaibangla',
    name: 'Jai Bangla Pension Portal',
    domain: 'jaibangla.wb.gov.in',
    url: 'https://jaibangla.wb.gov.in',
    level: 'West Bengal Government',
    category: 'Pension & Social Security',
    description: 'Unified WB portal for Taposili Bandhu, Jai Johar, Manabik, and Old Age/Widow pensions.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-suda-wb',
    name: 'SUDA West Bengal (Banglar Bari Urban)',
    domain: 'sudawb.org',
    url: 'https://www.sudawb.org',
    level: 'West Bengal Government',
    category: 'Housing & Municipal',
    description: 'State Urban Development Agency handling municipal housing and urban welfare programmes.',
    status: 'verified',
    lastVerified: '2026-12'
  },

  // Education, Scholarships & Loans
  {
    id: 'web-nsp',
    name: 'National Scholarship Portal (NSP)',
    domain: 'scholarships.gov.in',
    url: 'https://scholarships.gov.in',
    level: 'Central Government',
    category: 'Education & Scholarships',
    description: 'Centralized portal for Central Government scholarships (CSSS, NMMS, PM-YASASVI, AICTE).',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-svmcm',
    name: 'SVMCM Scholarship Portal (WB)',
    domain: 'svmcm.wbhed.gov.in',
    url: 'https://svmcm.wbhed.gov.in',
    level: 'West Bengal Government',
    category: 'Education & Scholarships',
    description: 'Swami Vivekananda Merit-cum-Means fresh and renewal scholarship portal for WB students.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-aikyashree',
    name: 'Aikyashree (WBMDFC Scholarships)',
    domain: 'wbmdfcscholarship.in',
    url: 'https://wbmdfcscholarship.in',
    level: 'West Bengal Government',
    category: 'Education & Scholarships',
    description: 'West Bengal Minority Development & Finance Corporation scholarship portal.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-oasis',
    name: 'OASIS Scholarship Portal (SC/ST/OBC)',
    domain: 'oasis.gov.in',
    url: 'https://oasis.gov.in',
    level: 'West Bengal Government',
    category: 'Education & Scholarships',
    description: 'Pre-matric & Post-matric scholarships for SC, ST, and OBC students in West Bengal.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-wbscc',
    name: 'West Bengal Student Credit Card',
    domain: 'wbscc.wb.gov.in',
    url: 'https://wbscc.wb.gov.in',
    level: 'West Bengal Government',
    category: 'Loans & Credit',
    description: 'Apply for education loans up to ₹10 lakh backed by West Bengal Government guarantee.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-pm-vidyalaxmi',
    name: 'PM-Vidyalaxmi Education Loan Portal',
    domain: 'pmvidyalaxmi.co.in',
    url: 'https://pmvidyalaxmi.co.in',
    level: 'Central Government',
    category: 'Loans & Credit',
    description: 'Official portal for collateral-free & guarantor-free education loans to listed QHEIs.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-jansamarth',
    name: 'JanSamarth National Credit Portal',
    domain: 'jansamarth.in',
    url: 'https://www.jansamarth.in',
    level: 'Central Government',
    category: 'Loans & Credit',
    description: 'Check eligibility and apply across credit-linked Central schemes (Education, MUDRA, Agri).',
    status: 'verified',
    lastVerified: '2026-12'
  },

  // Healthcare
  {
    id: 'web-swasthyasathi',
    name: 'Swasthya Sathi (West Bengal)',
    domain: 'swasthyasathi.gov.in',
    url: 'https://swasthyasathi.gov.in',
    level: 'West Bengal Government',
    category: 'Healthcare',
    description: 'Hospital empanelment list, card status, and cashless scheme info for WB residents.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-pmjay',
    name: 'Ayushman Bharat PM-JAY Beneficiary Portal',
    domain: 'beneficiary.nha.gov.in',
    url: 'https://beneficiary.nha.gov.in',
    level: 'Central Government',
    category: 'Healthcare',
    description: 'Check eligibility, complete e-KYC, and download Ayushman & Vay Vandana (70+) cards.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-abha',
    name: 'ABHA (Ayushman Bharat Health Account)',
    domain: 'abha.abdm.gov.in',
    url: 'https://abha.abdm.gov.in',
    level: 'Central Government',
    category: 'Healthcare',
    description: 'Create and manage your 14-digit digital health ID linked to prescriptions and lab records.',
    status: 'verified',
    lastVerified: '2026-12'
  },

  // Identity, Tax, Labour & Transport
  {
    id: 'web-uidai',
    name: 'UIDAI / myAadhaar',
    domain: 'myaadhaar.uidai.gov.in',
    url: 'https://myaadhaar.uidai.gov.in',
    level: 'Central Government',
    category: 'Documents & Identity',
    description: 'Download e-Aadhaar, update address, check enrolment status, and lock biometrics.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-incometax',
    name: 'Income Tax e-Filing Portal',
    domain: 'incometax.gov.in',
    url: 'https://www.incometax.gov.in',
    level: 'Central Government',
    category: 'Business & Tax',
    description: 'Instant e-PAN, Aadhaar-PAN linking, ITR filing, and Form 26AS/AIS access.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-voters',
    name: 'Voters’ Services Portal (ECI)',
    domain: 'voters.eci.gov.in',
    url: 'https://voters.eci.gov.in',
    level: 'Central Government',
    category: 'Documents & Identity',
    description: 'New voter registration (Form 6), correction (Form 8), and e-EPIC download.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-passport',
    name: 'Passport Seva (MEA)',
    domain: 'passportindia.gov.in',
    url: 'https://www.passportindia.gov.in',
    level: 'Central Government',
    category: 'Documents & Identity',
    description: 'Fresh passport, renewal, Tatkaal, and PCC applications with appointment booking.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-parivahan',
    name: 'Parivahan Sewa (Sarathi & Vahan)',
    domain: 'parivahan.gov.in',
    url: 'https://parivahan.gov.in',
    level: 'Central Government',
    category: 'Transport & Driving',
    description: 'Learner’s/Driving Licence, vehicle RC services, PUC lookup, and e-Challan payments.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-epfo',
    name: 'EPFO Member Portal',
    domain: 'epfindia.gov.in',
    url: 'https://www.epfindia.gov.in',
    level: 'Central Government',
    category: 'Employment & Youth',
    description: 'Provident Fund UAN activation, passbook check, KYC, transfer, and withdrawal claims.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-esic',
    name: 'ESIC Portal',
    domain: 'esic.gov.in',
    url: 'https://www.esic.gov.in',
    level: 'Central Government',
    category: 'Employment & Youth',
    description: 'Employees’ State Insurance medical and cash benefit services for insured workers.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-ncs',
    name: 'National Career Service (NCS)',
    domain: 'ncs.gov.in',
    url: 'https://www.ncs.gov.in',
    level: 'Central Government',
    category: 'Employment & Youth',
    description: 'Government job listings, employment exchange registration, and career counselling.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-eshram',
    name: 'e-Shram Portal',
    domain: 'eshram.gov.in',
    url: 'https://eshram.gov.in',
    level: 'Central Government',
    category: 'Employment & Youth',
    description: 'National registration and UAN card for unorganized/informal workers.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-gst',
    name: 'GST Portal',
    domain: 'gst.gov.in',
    url: 'https://www.gst.gov.in',
    level: 'Central Government',
    category: 'Business & Tax',
    description: 'GST registration, returns filing, e-invoicing links, and taxpayer verification.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-udyam',
    name: 'Udyam Registration (MSME)',
    domain: 'udyamregistration.gov.in',
    url: 'https://udyamregistration.gov.in',
    level: 'Central Government',
    category: 'Business & Tax',
    description: 'Official free paperless MSME registration portal (Ministry of MSME).',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-pmkisan',
    name: 'PM-KISAN Samman Nidhi',
    domain: 'pmkisan.gov.in',
    url: 'https://pmkisan.gov.in',
    level: 'Central Government',
    category: 'Agriculture',
    description: 'Farmer registration, e-KYC, beneficiary list, and ₹6,000/yr instalment tracking.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-krishakbandhu',
    name: 'Krishak Bandhu (West Bengal)',
    domain: 'krishakbandhu.net',
    url: 'https://krishakbandhu.net',
    level: 'West Bengal Government',
    category: 'Agriculture',
    description: 'WB farmer financial assistance and death-benefit portal.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-pm-suryaghar',
    name: 'PM Surya Ghar: Muft Bijli Yojana',
    domain: 'pmsuryaghar.gov.in',
    url: 'https://pmsuryaghar.gov.in',
    level: 'Central Government',
    category: 'Housing & Energy',
    description: 'Apply for residential rooftop solar installation subsidy.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-pm-vishwakarma',
    name: 'PM Vishwakarma Portal',
    domain: 'pmvishwakarma.gov.in',
    url: 'https://pmvishwakarma.gov.in',
    level: 'Central Government',
    category: 'Employment & Youth',
    description: 'Skill training, toolkit support, and collateral-free loans for traditional artisans.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-indiapost',
    name: 'India Post',
    domain: 'indiapost.gov.in',
    url: 'https://www.indiapost.gov.in',
    level: 'Central Government',
    category: 'General & Citizen Portals',
    description: 'Speed Post tracking, Sukanya Samriddhi, Post Office savings, and POPSK info.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-consumer',
    name: 'National Consumer Helpline (NCH)',
    domain: 'consumerhelpline.gov.in',
    url: 'https://consumerhelpline.gov.in',
    level: 'Central Government',
    category: 'Grievance & Rights',
    description: 'Lodge consumer complaints and track dispute resolution (Helpline: 1915).',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-rti',
    name: 'RTI Online (Central)',
    domain: 'rtionline.gov.in',
    url: 'https://rtionline.gov.in',
    level: 'Central Government',
    category: 'Grievance & Rights',
    description: 'File Right to Information requests and first appeals to Central public authorities.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-pgportal',
    name: 'CPGRAMS (Public Grievances)',
    domain: 'pgportal.gov.in',
    url: 'https://pgportal.gov.in',
    level: 'Central Government',
    category: 'Grievance & Rights',
    description: 'Centralized Public Grievance Redress and Monitoring System for service complaints.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-utkarsh',
    name: 'Utkarsh Bangla (PBSSD)',
    domain: 'pbssd.gov.in',
    url: 'https://www.pbssd.gov.in',
    level: 'West Bengal Government',
    category: 'Employment & Youth',
    description: 'West Bengal free vocational skill training centres and course enrolment.',
    status: 'verified',
    lastVerified: '2026-12'
  },
  {
    id: 'web-empbank',
    name: 'Employment Bank WB (Yuvashree)',
    domain: 'employmentbankwb.gov.in',
    url: 'https://employmentbankwb.gov.in',
    level: 'West Bengal Government',
    category: 'Employment & Youth',
    description: 'State employment exchange portal for job seekers and Yuvashree assistance.',
    status: 'verified',
    lastVerified: '2026-12'
  }
];
