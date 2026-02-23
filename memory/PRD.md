# MediScribe AI - Product Requirements Document

## Overview
MediScribe AI is an AI-powered healthcare mobile application designed for doctors to record, transcribe, and generate clinical records from patient consultations. It supports 12+ Indian languages and provides advanced AI features including disease prediction, differential diagnoses, and smart prescription analysis.

## Target Users
- Primary: Doctors, General Practitioners, Specialists
- Secondary: Healthcare administrators, Medical staff

## Core Features

### 1. Authentication
- **Email/Password Authentication**: JWT-based secure login/registration
- **Google OAuth**: Emergent-based social login integration
- **Session Management**: 7-day token validity with secure cookie handling

### 2. Patient Management
- **Patient Registration**: Comprehensive patient profile creation
  - Basic info: Name, Age, Gender
  - Contact: Phone, Email
  - Medical: Blood group, Weight, Known allergies, Medical history notes
- **Patient Search**: Search by name or phone number
- **Patient Details**: View full profile with consultation history
- **Patient CRUD**: Create, Read, Update operations

### 3. Consultation Workflow
- **Setup Phase**:
  - Select patient from list
  - Choose conversation language (12+ Indian languages supported)
  - Obtain patient consent for recording
  
- **Recording Phase**:
  - Real-time audio recording using device microphone
  - Duration timer display
  - Ability to record multiple segments
  
- **Transcription Phase**:
  - AI-powered speech-to-text using OpenAI Whisper
  - Multi-language support
  - Real-time transcription display

- **Clinical Record Generation**:
  - AI generates structured clinical record from transcript
  - Fields: Chief complaint, HPI, PMH, Examination findings, Diagnosis, Prescription, Follow-up

### 4. AI-Powered Features

#### Disease Prediction
- Multiple differential diagnoses with confidence scores (0-100%)
- ICD code references
- Evidence-based reasoning for each diagnosis

#### Severity Assessment
- Four levels: Mild, Moderate, Severe, Emergency
- Explanation of severity determination
- Color-coded visual indicators

#### Red Flag Detection
- Critical symptom identification
- Urgency levels: Immediate, Urgent, Monitor
- Recommended actions for each flag

#### Smart Prescription Analysis
- **Drug Interaction Check**: Identifies potential conflicts between medications
- **Allergy Alert**: Cross-references with patient's known allergies
- **Dose Recommendations**: Age/weight-appropriate dosing suggestions
- **Generic Alternatives**: Cost-saving medication options
- **Overall Safety Score**: 0-100 prescription safety rating

### 5. Dashboard
- Welcome greeting with doctor name
- Statistics cards: Total patients, Consultations, Today's visits, Prescriptions
- Quick action buttons
- Recent consultations list

### 6. Settings
- User profile display
- Language preferences
- Supported languages display
- Logout functionality

## Technical Specifications

### Frontend
- **Framework**: React Native with Expo
- **Router**: Expo Router (file-based routing)
- **State Management**: React hooks, AsyncStorage
- **Audio**: expo-audio for recording
- **Navigation**: Tab-based with stack modals
- **UI Components**: Custom styled components with Shadows and Radius

### Backend
- **Framework**: FastAPI (Python)
- **Database**: MongoDB (Motor async driver)
- **Authentication**: JWT with bcrypt password hashing
- **AI Integration**: Emergent Integrations Library
  - OpenAI Whisper for transcription
  - GPT-4.1 for clinical record generation and analysis

### Supported Languages
1. English (en)
2. Hindi (hi)
3. Tamil (ta)
4. Telugu (te)
5. Kannada (kn)
6. Malayalam (ml)
7. Bengali (bn)
8. Marathi (mr)
9. Gujarati (gu)
10. Punjabi (pa)
11. Odia (or)
12. Auto-detect (auto)

## API Endpoints

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `GET /api/auth/me` - Get current user
- `GET /api/auth/session` - Google OAuth session exchange
- `POST /api/auth/logout` - Logout

### Patients
- `POST /api/patients` - Create patient
- `GET /api/patients` - List patients
- `GET /api/patients/{id}` - Get patient details
- `PUT /api/patients/{id}` - Update patient

### Consultations
- `POST /api/consultations` - Create consultation
- `GET /api/consultations` - List consultations
- `GET /api/consultations/{id}` - Get consultation details
- `PUT /api/consultations/{id}` - Update consultation

### AI Features
- `POST /api/ai/transcribe` - Audio transcription
- `POST /api/ai/generate-clinical-record` - Generate clinical record from transcript
- `POST /api/ai/predict-disease` - Standalone disease prediction
- `POST /api/ai/smart-prescription` - Prescription safety analysis
- `POST /api/ai/generate-prescription` - Generate prescription document

### Dashboard
- `GET /api/dashboard/stats` - Dashboard statistics

### Prescriptions
- `GET /api/prescriptions` - List prescriptions
- `GET /api/prescriptions/{id}` - Get prescription details

## Data Models

### User
```json
{
  "user_id": "string",
  "email": "string",
  "name": "string",
  "role": "doctor|admin",
  "specialty": "string?",
  "language_preference": "string",
  "picture": "string?"
}
```

### Patient
```json
{
  "patient_id": "string",
  "doctor_id": "string",
  "name": "string",
  "age": "number",
  "gender": "Male|Female|Other",
  "phone": "string?",
  "email": "string?",
  "blood_group": "string?",
  "allergies": ["string"],
  "medical_history_notes": "string?",
  "consultation_count": "number"
}
```

### Consultation
```json
{
  "consultation_id": "string",
  "doctor_id": "string",
  "patient_id": "string",
  "patient_name": "string",
  "transcript": "string",
  "clinical_record": {
    "chief_complaint": "string",
    "history_of_present_illness": "string",
    "past_medical_history": "string",
    "examination_findings": "string",
    "diagnosis": "string",
    "differential_diagnoses": [{
      "condition": "string",
      "confidence": "number",
      "reasoning": "string",
      "icd_code": "string?"
    }],
    "severity": "mild|moderate|severe|emergency",
    "severity_reasoning": "string",
    "red_flags": [{
      "flag": "string",
      "urgency": "immediate|urgent|monitor",
      "action": "string?"
    }],
    "prescription": [{
      "medication": "string",
      "dosage": "string",
      "frequency": "string",
      "duration": "string"
    }],
    "follow_up": "string",
    "additional_notes": "string"
  },
  "language": "string",
  "status": "in_progress|completed",
  "consent_given": "boolean"
}
```

## Security & Compliance
- HIPAA-compliant data handling
- JWT-based authentication with 7-day expiry
- Secure password hashing with bcrypt
- Session-based authentication with HTTP-only cookies
- Patient consent required before recording

## Version
- **Version**: 1.0.0
- **Created**: February 2026
- **Last Updated**: February 2026
