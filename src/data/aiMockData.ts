import type { AIInsight } from '../types';
import { shiftDemoDates } from '../utils/date';
import { CLINICAL_DEMO_TODAY } from './demoToday';

const authoredAiInsights: AIInsight[] = [
  {
    id: 'AI001',
    patientId: 'P004',
    type: 'Risk Assessment',
    confidence: 87,
    description: 'High risk of stroke detected based on AFib pattern and age factors',
    recommendations: [
      'Immediate anticoagulation therapy',
      'Cardiology consultation within 48 hours',
      'Continuous cardiac monitoring recommended'
    ],
    createdAt: '2024-03-02T10:30:00Z',
    severity: 'Critical'
  },
  {
    id: 'AI002',
    patientId: 'P002',
    type: 'Anomaly Detection',
    confidence: 92,
    description: 'Blood pressure readings show concerning upward trend over past 3 visits',
    recommendations: [
      'Increase monitoring frequency to twice daily',
      'Consider medication adjustment',
      'Lifestyle modification counseling'
    ],
    createdAt: '2024-02-28T14:15:00Z',
    severity: 'High'
  },
  {
    id: 'AI003',
    patientId: 'P005',
    type: 'Treatment Recommendation',
    confidence: 85,
    description: 'HbA1c levels suggest need for treatment intensification',
    recommendations: [
      'Add GLP-1 agonist to current regimen',
      'Diabetes education program enrollment',
      'Nutritionist consultation'
    ],
    createdAt: '2024-02-25T09:45:00Z',
    severity: 'Medium'
  },
  {
    id: 'AI004',
    patientId: 'P008',
    type: 'Diagnosis Support',
    confidence: 89,
    description: 'Lipid panel indicates high cardiovascular risk',
    recommendations: [
      'High-intensity statin therapy indicated',
      'Lifestyle intervention program',
      '6-week follow-up for lipid recheck'
    ],
    createdAt: '2024-03-05T11:20:00Z',
    severity: 'High'
  },
  {
    id: 'AI005',
    patientId: 'P003',
    type: 'Risk Assessment',
    confidence: 78,
    description: 'Low risk pregnancy progression. All markers within normal range.',
    recommendations: [
      'Continue routine prenatal care',
      'Schedule glucose screening at 24 weeks',
      'Maintain current nutrition plan'
    ],
    createdAt: '2024-03-03T16:00:00Z',
    severity: 'Low'
  },
  {
    id: 'AI006',
    patientId: 'P006',
    type: 'Diagnosis Support',
    confidence: 81,
    description: 'Pattern analysis suggests mechanical rather than inflammatory back pain',
    recommendations: [
      'Physical therapy referral',
      'Core strengthening exercises',
      'Ergonomics assessment'
    ],
    createdAt: '2024-03-04T13:30:00Z',
    severity: 'Medium'
  }
];

export const aiInsights = shiftDemoDates(authoredAiInsights, CLINICAL_DEMO_TODAY, ['createdAt']);
