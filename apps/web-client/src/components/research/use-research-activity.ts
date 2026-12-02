'use client';

import { useContext } from 'react';
import {
  ResearchActivityContext,
  type ResearchActivityContextValue,
} from './research-activity-provider';

export function useResearchActivity(): ResearchActivityContextValue {
  return useContext(ResearchActivityContext);
}
