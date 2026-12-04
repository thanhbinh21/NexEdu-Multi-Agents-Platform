interface WizardStepVisualCompletionInput {
  stepId: number;
  currentStep: number;
  isComplete: boolean;
  isUnlocked: boolean;
}

export type ContentWizardStep = 1 | 4;

export interface ContentStepValidation {
  step1: boolean;
}

export function restoreContentWizardProgress(rawValue: string | null): ContentWizardStep {
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || Math.trunc(parsed) < 2) return 1;
  return 4;
}

export function normalizeContentWizardStep(requestedStep: number): ContentWizardStep {
  return requestedStep <= 1 ? 1 : 4;
}

export function advanceContentWizardProgress(
  highestUnlockedStep: ContentWizardStep,
  completedStep: ContentWizardStep,
  saveSucceeded: boolean,
): ContentWizardStep {
  if (!saveSucceeded || completedStep !== highestUnlockedStep || highestUnlockedStep === 4) {
    return highestUnlockedStep;
  }
  return 4;
}

export function getHighestAccessibleContentStep(
  highestUnlockedStep: ContentWizardStep,
  isPublished: boolean,
  validation: ContentStepValidation,
): ContentWizardStep {
  if (isPublished) return 4;
  return highestUnlockedStep === 4 && validation.step1 ? 4 : 1;
}

export function isWizardStepDisplayedAsComplete({
  stepId,
  currentStep,
  isComplete,
  isUnlocked,
}: WizardStepVisualCompletionInput): boolean {
  return stepId < currentStep && isUnlocked && isComplete;
}
