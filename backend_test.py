#!/usr/bin/env python3
"""
Comprehensive Backend API Testing for MediScribe AI
Tests all backend endpoints with proper authentication flow
"""

import requests
import json
import sys
from datetime import datetime

# Use the external URL from frontend .env
BASE_URL = "https://doctor-patient-app-4.preview.emergentagent.com/api"

class APITester:
    def __init__(self):
        self.token = None
        self.patient_id = None
        self.consultation_id = None
        self.session = requests.Session()
        self.session.headers.update({
            'Content-Type': 'application/json',
            'Accept': 'application/json'
        })
        
    def log(self, message):
        print(f"[{datetime.now().strftime('%H:%M:%S')}] {message}")
        
    def test_endpoint(self, method, endpoint, data=None, expected_status=200, description=""):
        url = f"{BASE_URL}{endpoint}"
        self.log(f"Testing {method} {endpoint} - {description}")
        
        try:
            if method.upper() == 'GET':
                response = self.session.get(url)
            elif method.upper() == 'POST':
                response = self.session.post(url, json=data)
            elif method.upper() == 'PUT':
                response = self.session.put(url, json=data)
            else:
                self.log(f"❌ Unsupported method: {method}")
                return False
                
            self.log(f"   Status: {response.status_code}")
            
            if response.status_code != expected_status:
                self.log(f"❌ Expected {expected_status}, got {response.status_code}")
                self.log(f"   Response: {response.text[:200]}...")
                return False
                
            try:
                response_data = response.json()
                self.log(f"✅ Success - Response keys: {list(response_data.keys()) if isinstance(response_data, dict) else type(response_data)}")
                return response_data
            except:
                self.log(f"✅ Success - Non-JSON response: {response.text[:100]}")
                return True
                
        except requests.exceptions.RequestException as e:
            self.log(f"❌ Network error: {str(e)}")
            return False
        except Exception as e:
            self.log(f"❌ Error: {str(e)}")
            return False
    
    def set_auth_header(self, token):
        """Set Authorization header for authenticated requests"""
        self.session.headers.update({
            'Authorization': f'Bearer {token}'
        })
        self.token = token
        
    def test_auth_flow(self):
        """Test authentication endpoints"""
        self.log("\n=== TESTING AUTHENTICATION FLOW ===")
        
        # Test login with provided credentials
        login_data = {
            "email": "doctor@test.com",
            "password": "test123"
        }
        
        result = self.test_endpoint('POST', '/auth/login', login_data, 200, "Login with test credentials")
        if not result:
            # Try to register the user first
            self.log("Login failed, attempting to register user...")
            register_data = {
                "email": "doctor@test.com", 
                "password": "test123",
                "name": "Dr. Test User",
                "role": "doctor",
                "specialty": "General Medicine"
            }
            
            register_result = self.test_endpoint('POST', '/auth/register', register_data, 200, "Register new user")
            if register_result and 'token' in register_result:
                self.set_auth_header(register_result['token'])
                return True
            else:
                return False
        else:
            if 'token' in result:
                self.set_auth_header(result['token'])
                return True
            return False
    
    def test_user_info(self):
        """Test getting current user info"""
        self.log("\n=== TESTING USER INFO ===")
        result = self.test_endpoint('GET', '/auth/me', None, 200, "Get current user info")
        return bool(result)
    
    def test_dashboard(self):
        """Test dashboard statistics"""
        self.log("\n=== TESTING DASHBOARD ===")
        result = self.test_endpoint('GET', '/dashboard/stats', None, 200, "Get dashboard statistics")
        return bool(result)
    
    def test_patient_management(self):
        """Test patient CRUD operations"""
        self.log("\n=== TESTING PATIENT MANAGEMENT ===")
        
        # List patients (should work even if empty)
        list_result = self.test_endpoint('GET', '/patients', None, 200, "List all patients")
        if not list_result:
            return False
            
        # Create multiple patients for pagination testing
        patients_data = [
            {
                "name": "Sarah Johnson",
                "age": 32,
                "gender": "Female",
                "phone": "+91 9876543210",
                "blood_group": "A+",
                "allergies": ["Aspirin", "Penicillin"]
            },
            {
                "name": "John Smith",
                "age": 45,
                "gender": "Male", 
                "phone": "+91 9876543211",
                "blood_group": "O+",
                "allergies": []
            },
            {
                "name": "Emily Davis",
                "age": 28,
                "gender": "Female",
                "phone": "+91 9876543212", 
                "blood_group": "B+",
                "allergies": ["Nuts"]
            },
            {
                "name": "Michael Brown",
                "age": 55,
                "gender": "Male",
                "phone": "+91 9876543213",
                "blood_group": "AB+", 
                "allergies": []
            },
            {
                "name": "Jessica Wilson",
                "age": 35,
                "gender": "Female",
                "phone": "+91 9876543214",
                "blood_group": "A-",
                "allergies": ["Shellfish"]
            },
            {
                "name": "David Johnson",
                "age": 40,
                "gender": "Male",
                "phone": "+91 9876543215", 
                "blood_group": "O-",
                "allergies": []
            }
        ]
        
        # Create all patients
        for i, patient_data in enumerate(patients_data):
            create_result = self.test_endpoint('POST', '/patients', patient_data, 200, f"Create patient {i+1}")
            if not create_result or not isinstance(create_result, dict):
                return False
                
            # Store first patient_id for future tests
            if i == 0:
                self.patient_id = create_result.get('patient_id')
                if not self.patient_id:
                    self.log("❌ No patient_id in response")
                    return False
            
        # Get specific patient
        get_result = self.test_endpoint('GET', f'/patients/{self.patient_id}', None, 200, "Get patient details")
        if not get_result:
            return False
            
        return True
    
    def test_consultation_management(self):
        """Test consultation CRUD operations"""
        self.log("\n=== TESTING CONSULTATION MANAGEMENT ===")
        
        if not self.patient_id:
            self.log("❌ No patient_id available for consultation test")
            return False
            
        # List consultations (should work even if empty)
        list_result = self.test_endpoint('GET', '/consultations', None, 200, "List all consultations")
        if not list_result:
            return False
            
        # Create multiple consultations for pagination testing
        consultation_count = 15  # Create enough for pagination
        
        for i in range(consultation_count):
            consultation_data = {
                "patient_id": self.patient_id,
                "language": "en",
                "consent_given": True
            }
            
            create_result = self.test_endpoint('POST', '/consultations', consultation_data, 200, f"Create consultation {i+1}")
            if not create_result or not isinstance(create_result, dict):
                return False
                
            # Store first consultation_id for future tests
            if i == 0:
                self.consultation_id = create_result.get('consultation_id')
                if not self.consultation_id:
                    self.log("❌ No consultation_id in response")
                    return False
            
        # Get specific consultation
        get_result = self.test_endpoint('GET', f'/consultations/{self.consultation_id}', None, 200, "Get consultation details")
        return bool(get_result)
    
    def test_ai_clinical_record(self):
        """Test AI clinical record generation"""
        self.log("\n=== TESTING AI CLINICAL RECORD GENERATION ===")
        
        clinical_data = {
            "transcript": "Patient complains of headache and fever for 2 days. Has taken paracetamol but no relief. Temperature is 101°F. Blood pressure is normal. Patient feels tired and has body aches. No nausea or vomiting. Appetite is reduced.",
            "language": "en",
            "patient_info": {
                "name": "Sarah Johnson",
                "age": 32,
                "gender": "Female",
                "allergies": ["Aspirin", "Penicillin"]
            }
        }
        
        result = self.test_endpoint('POST', '/ai/generate-clinical-record', clinical_data, 200, "Generate clinical record from transcript")
        
        if result and isinstance(result, dict) and 'clinical_record' in result:
            clinical_record = result['clinical_record']
            expected_fields = ['chief_complaint', 'diagnosis', 'differential_diagnoses', 'severity', 'red_flags']
            missing_fields = [field for field in expected_fields if field not in clinical_record]
    
    def test_paginated_patients(self):
        """Test paginated patients API endpoints specifically"""
        self.log("\n=== TESTING PAGINATED PATIENTS API ===")
        
        # Test page 1 with limit 5
        result1 = self.test_endpoint('GET', '/patients?page=1&limit=5', None, 200, "Get patients page 1, limit 5")
        if not result1:
            return False
            
        # Validate pagination structure
        if not self.validate_pagination_response(result1, "patients page 1"):
            return False
            
        # Test page 2 with limit 5
        result2 = self.test_endpoint('GET', '/patients?page=2&limit=5', None, 200, "Get patients page 2, limit 5")
        if not result2:
            return False
            
        if not self.validate_pagination_response(result2, "patients page 2"):
            return False
            
        # Test search functionality
        search_result = self.test_endpoint('GET', '/patients?search=John', None, 200, "Search patients with 'John'")
        if not search_result:
            return False
            
        if not self.validate_pagination_response(search_result, "patients search"):
            return False
            
        # Verify search actually filters results
        if isinstance(search_result.get('data'), list):
            for patient in search_result['data']:
                if 'John' not in patient.get('name', '') and 'John' not in patient.get('phone', ''):
                    self.log(f"❌ Search result contains non-matching patient: {patient.get('name')}")
                    return False
            self.log(f"✅ Search filtering working correctly - found {len(search_result['data'])} matching patients")
        
        return True
    
    def test_paginated_consultations(self):
        """Test paginated consultations API endpoints specifically"""
        self.log("\n=== TESTING PAGINATED CONSULTATIONS API ===")
        
        # Test page 1 with limit 10
        result1 = self.test_endpoint('GET', '/consultations?page=1&limit=10', None, 200, "Get consultations page 1, limit 10")
        if not result1:
            return False
            
        # Validate pagination structure  
        if not self.validate_pagination_response(result1, "consultations page 1"):
            return False
            
        # Test page 2 with limit 10
        result2 = self.test_endpoint('GET', '/consultations?page=2&limit=10', None, 200, "Get consultations page 2, limit 10")
        if not result2:
            return False
            
        if not self.validate_pagination_response(result2, "consultations page 2"):
            return False
            
        return True
    
    def validate_pagination_response(self, response, context):
        """Validate that response has correct pagination structure"""
        if not isinstance(response, dict):
            self.log(f"❌ {context}: Response is not a dictionary")
            return False
            
        # Check for required fields
        if 'data' not in response:
            self.log(f"❌ {context}: Missing 'data' field")
            return False
            
        if 'pagination' not in response:
            self.log(f"❌ {context}: Missing 'pagination' field")
            return False
            
        # Validate data field
        if not isinstance(response['data'], list):
            self.log(f"❌ {context}: 'data' field is not a list")
            return False
            
        # Validate pagination object
        pagination = response['pagination']
        required_pagination_fields = ['page', 'limit', 'total', 'pages']
        
        for field in required_pagination_fields:
            if field not in pagination:
                self.log(f"❌ {context}: Missing '{field}' in pagination object")
                return False
                
        # Validate pagination field types
        for field in ['page', 'limit', 'total', 'pages']:
            if not isinstance(pagination[field], int):
                self.log(f"❌ {context}: '{field}' should be an integer, got {type(pagination[field])}")
                return False
                
        self.log(f"✅ {context}: Pagination structure is valid - page: {pagination['page']}, limit: {pagination['limit']}, total: {pagination['total']}, pages: {pagination['pages']}")
        self.log(f"✅ {context}: Returned {len(response['data'])} items")
        
        return True
    
    def test_ai_clinical_record(self):
        """Test AI clinical record generation"""
        self.log("\n=== TESTING AI CLINICAL RECORD GENERATION ===")
        
        clinical_data = {
            "transcript": "Patient complains of headache and fever for 2 days. Has taken paracetamol but no relief. Temperature is 101°F. Blood pressure is normal. Patient feels tired and has body aches. No nausea or vomiting. Appetite is reduced.",
            "language": "en",
            "patient_info": {
                "name": "Sarah Johnson",
                "age": 32,
                "gender": "Female",
                "allergies": ["Aspirin", "Penicillin"]
            }
        }
        
        result = self.test_endpoint('POST', '/ai/generate-clinical-record', clinical_data, 200, "Generate clinical record from transcript")
        
        if result and isinstance(result, dict) and 'clinical_record' in result:
            clinical_record = result['clinical_record']
            expected_fields = ['chief_complaint', 'diagnosis', 'differential_diagnoses', 'severity', 'red_flags']
            missing_fields = [field for field in expected_fields if field not in clinical_record]
            
            if missing_fields:
                self.log(f"❌ Missing expected fields in clinical record: {missing_fields}")
                return False
            else:
                self.log(f"✅ Clinical record contains all expected fields")
                return True
        
        return False
    
    def test_ai_smart_prescription(self):
        """Test AI smart prescription analysis"""
        self.log("\n=== TESTING AI SMART PRESCRIPTION ANALYSIS ===")
        
        prescription_data = {
            "medications": [
                {
                    "medication": "Paracetamol",
                    "dosage": "500mg",
                    "frequency": "TDS",
                    "duration": "3 days"
                },
                {
                    "medication": "Ibuprofen",
                    "dosage": "400mg", 
                    "frequency": "BDS",
                    "duration": "5 days"
                }
            ],
            "patient_info": {
                "name": "Sarah Johnson",
                "age": 32,
                "gender": "Female",
                "weight": 65,
                "allergies": ["Aspirin", "Penicillin"]
            }
        }
        
        result = self.test_endpoint('POST', '/ai/smart-prescription', prescription_data, 200, "Smart prescription analysis")
        
        if result and isinstance(result, dict):
            expected_fields = ['drug_interactions', 'allergy_alerts', 'dose_recommendations', 'overall_safety_score']
            missing_fields = [field for field in expected_fields if field not in result]
            
            if missing_fields:
                self.log(f"❌ Missing expected fields in prescription analysis: {missing_fields}")
                return False
            else:
                self.log(f"✅ Prescription analysis contains all expected fields")
                return True
        
        return False
    
    def test_ai_analyze_emotions(self):
        """Test AI emotion analysis from transcript text"""
        self.log("\n=== TESTING AI EMOTION ANALYSIS ===")
        
        emotion_data = {
            "text": "Doctor, I've been having severe chest pain for 3 days. I'm very worried and scared. The pain is unbearable."
        }
        
        result = self.test_endpoint('POST', '/ai/analyze-emotions', emotion_data, 200, "Analyze emotions from text")
        
        if result and isinstance(result, dict):
            expected_fields = ['emotions', 'dominant_emotion', 'stress_level', 'patient_distress']
            missing_fields = [field for field in expected_fields if field not in result]
            
            if missing_fields:
                self.log(f"❌ Missing expected fields in emotion analysis: {missing_fields}")
                return False
            else:
                # Validate emotions array structure
                if 'emotions' in result and isinstance(result['emotions'], list) and len(result['emotions']) > 0:
                    emotion = result['emotions'][0]
                    emotion_fields = ['type', 'confidence', 'indicators']
                    missing_emotion_fields = [f for f in emotion_fields if f not in emotion]
                    if missing_emotion_fields:
                        self.log(f"❌ Missing emotion fields: {missing_emotion_fields}")
                        return False
                
                self.log(f"✅ Emotion analysis contains all expected fields and structure")
                self.log(f"   Dominant emotion: {result.get('dominant_emotion', 'N/A')}")
                self.log(f"   Stress level: {result.get('stress_level', 'N/A')}")
                return True
        
        return False
    
    def test_ai_detect_language(self):
        """Test AI language detection from text"""
        self.log("\n=== TESTING AI LANGUAGE DETECTION ===")
        
        language_data = {
            "text": "Hello doctor, I have been feeling unwell. मुझे बुखार है।"
        }
        
        result = self.test_endpoint('POST', '/ai/detect-language', language_data, 200, "Detect language from text")
        
        if result and isinstance(result, dict):
            expected_fields = ['primary_language', 'detected_languages', 'is_multilingual']
            missing_fields = [field for field in expected_fields if field not in result]
            
            if missing_fields:
                self.log(f"❌ Missing expected fields in language detection: {missing_fields}")
                return False
            else:
                # Validate detected_languages array structure
                if 'detected_languages' in result and isinstance(result['detected_languages'], list):
                    if len(result['detected_languages']) > 0:
                        lang = result['detected_languages'][0]
                        lang_fields = ['code', 'name', 'percentage']
                        missing_lang_fields = [f for f in lang_fields if f not in lang]
                        if missing_lang_fields:
                            self.log(f"❌ Missing language fields: {missing_lang_fields}")
                            return False
                
                self.log(f"✅ Language detection contains all expected fields and structure")
                self.log(f"   Primary language: {result.get('primary_language', 'N/A')}")
                self.log(f"   Is multilingual: {result.get('is_multilingual', 'N/A')}")
                return True
        
        return False
    
    def test_ai_identify_speakers(self):
        """Test AI speaker identification in transcript"""
        self.log("\n=== TESTING AI SPEAKER IDENTIFICATION ===")
        
        speaker_data = {
            "transcript": "How long have you been experiencing this pain? About 3 days doctor. It started suddenly. Let me examine you. Does it hurt when I press here? Yes, that's very painful."
        }
        
        result = self.test_endpoint('POST', '/ai/identify-speakers', speaker_data, 200, "Identify speakers in transcript")
        
        if result and isinstance(result, dict):
            expected_fields = ['segments']
            missing_fields = [field for field in expected_fields if field not in result]
            
            if missing_fields:
                self.log(f"❌ Missing expected fields in speaker identification: {missing_fields}")
                return False
            else:
                # Validate segments array structure
                if 'segments' in result and isinstance(result['segments'], list) and len(result['segments']) > 0:
                    segment = result['segments'][0]
                    segment_fields = ['text', 'speaker']
                    missing_segment_fields = [f for f in segment_fields if f not in segment]
                    if missing_segment_fields:
                        self.log(f"❌ Missing segment fields: {missing_segment_fields}")
                        return False
                
                self.log(f"✅ Speaker identification contains all expected fields and structure")
                self.log(f"   Number of segments: {len(result.get('segments', []))}")
                return True
        
        return False
    
    def test_health_check(self):
        """Test API health check"""
        self.log("\n=== TESTING HEALTH CHECK ===")
        result = self.test_endpoint('GET', '/', None, 200, "API health check")
        return bool(result)
    
    def run_all_tests(self):
        """Run all backend API tests"""
        self.log("🚀 Starting MediScribe AI Backend API Tests")
        self.log(f"Base URL: {BASE_URL}")
        
        test_results = {}
        
        # Health check first
        test_results['health_check'] = self.test_health_check()
        
        # Authentication flow
        test_results['auth_flow'] = self.test_auth_flow()
        if not test_results['auth_flow']:
            self.log("❌ Authentication failed - stopping tests")
            return test_results
        
        # Authenticated endpoints
        test_results['user_info'] = self.test_user_info()
        test_results['dashboard'] = self.test_dashboard()
        test_results['patient_management'] = self.test_patient_management()
        test_results['consultation_management'] = self.test_consultation_management()
        
        # NEW: Pagination-specific tests
        test_results['paginated_patients'] = self.test_paginated_patients()
        test_results['paginated_consultations'] = self.test_paginated_consultations()
        
        # AI endpoints
        test_results['ai_clinical_record'] = self.test_ai_clinical_record()
        test_results['ai_smart_prescription'] = self.test_ai_smart_prescription()
        
        # NEW: Advanced AI endpoints
        test_results['ai_analyze_emotions'] = self.test_ai_analyze_emotions()
        test_results['ai_detect_language'] = self.test_ai_detect_language()
        test_results['ai_identify_speakers'] = self.test_ai_identify_speakers()
        
        return test_results

def main():
    tester = APITester()
    results = tester.run_all_tests()
    
    print("\n" + "="*60)
    print("📊 FINAL TEST RESULTS")
    print("="*60)
    
    passed = 0
    total = len(results)
    
    for test_name, result in results.items():
        status = "✅ PASS" if result else "❌ FAIL"
        print(f"{test_name.replace('_', ' ').title()}: {status}")
        if result:
            passed += 1
    
    print(f"\nOverall: {passed}/{total} tests passed")
    
    if passed == total:
        print("🎉 All tests passed!")
        return 0
    else:
        print("⚠️  Some tests failed - check logs above")
        return 1

if __name__ == "__main__":
    sys.exit(main())