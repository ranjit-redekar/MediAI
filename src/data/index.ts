import { patients } from './patients';
import { doctors } from './doctors';
import { appointments } from './appointments';
import { bills } from './billing';
import { medicines } from './pharmacy';
import { labTests } from './laboratory';
import { 
  aiInsights
} from './aiMockData';

export { patients } from './patients';
export { doctors } from './doctors';
export { appointments } from './appointments';
export { bills } from './billing';
export { medicines } from './pharmacy';
export { labTests } from './laboratory';
export { 
  aiInsights
} from './aiMockData';

// Export all data as a single object for easy access
export const db = {
  patients,
  doctors,
  appointments,
  bills,
  medicines,
  labTests,
  aiInsights
};
