import { describe, expect, it } from 'vitest';
import {
  advanceContentWizardProgress,
  getHighestAccessibleContentStep,
  isWizardStepDisplayedAsComplete,
  normalizeContentWizardStep,
  restoreContentWizardProgress,
} from './creator-resource-step-state';

describe('CONTENT wizard progression', () => {
  it('starts drafts at step 1 even when later fields are already valid', () => {
    expect(getHighestAccessibleContentStep(1, false, { step1: true })).toBe(1);
  });

  it('advances only after a successful explicit sequential save', () => {
    expect(advanceContentWizardProgress(1, 1, true)).toBe(4);
  });

  it('does not advance after a failed save or silent autosave', () => {
    expect(advanceContentWizardProgress(1, 1, false)).toBe(1);
  });

  it('keeps the merged content page open for lesson management even when no lesson exists', () => {
    expect(getHighestAccessibleContentStep(4, false, { step1: true })).toBe(4);
  });

  it('migrates old stored progress through the removed details and lesson steps', () => {
    expect(restoreContentWizardProgress('2')).toBe(4);
    expect(restoreContentWizardProgress('3')).toBe(4);
    expect(restoreContentWizardProgress('4')).toBe(4);
    expect(restoreContentWizardProgress('0')).toBe(1);
    expect(restoreContentWizardProgress('99')).toBe(4);
    expect(restoreContentWizardProgress('invalid')).toBe(1);
  });

  it('maps old CONTENT URLs to the merged page', () => {
    expect([1, 2, 3, 4, 5].map(normalizeContentWizardStep)).toEqual([1, 4, 4, 4, 4]);
  });

  it('keeps every step accessible for published content', () => {
    expect(getHighestAccessibleContentStep(1, true, { step1: false })).toBe(4);
  });

  it('relocks later steps when a required prerequisite becomes invalid', () => {
    expect(getHighestAccessibleContentStep(4, false, { step1: false })).toBe(1);
  });
});

describe('creator resource step completion indicator', () => {
  it.each([2, 3, 4])('keeps valid future step %i as a number', (stepId) => {
    expect(isWizardStepDisplayedAsComplete({
      stepId,
      currentStep: 1,
      isComplete: true,
      isUnlocked: false,
    })).toBe(false);
  });

  it('keeps the active step as a number even when its validation passes', () => {
    expect(isWizardStepDisplayedAsComplete({
      stepId: 1,
      currentStep: 1,
      isComplete: true,
      isUnlocked: true,
    })).toBe(false);
  });

  it('does not show a check for an unlocked future step', () => {
    expect(isWizardStepDisplayedAsComplete({
      stepId: 2,
      currentStep: 1,
      isComplete: true,
      isUnlocked: true,
    })).toBe(false);
  });

  it('marks a validated, unlocked previous step complete', () => {
    expect(isWizardStepDisplayedAsComplete({
      stepId: 2,
      currentStep: 3,
      isComplete: true,
      isUnlocked: true,
    })).toBe(true);
  });

  it('does not mark a previous step complete when its validation fails', () => {
    expect(isWizardStepDisplayedAsComplete({
      stepId: 2,
      currentStep: 3,
      isComplete: false,
      isUnlocked: true,
    })).toBe(false);
  });

  it('does not show a check for a step after navigating back', () => {
    expect(isWizardStepDisplayedAsComplete({
      stepId: 3,
      currentStep: 2,
      isComplete: true,
      isUnlocked: true,
    })).toBe(false);
  });

  it('does not mark a locked previous step complete', () => {
    expect(isWizardStepDisplayedAsComplete({
      stepId: 2,
      currentStep: 3,
      isComplete: true,
      isUnlocked: false,
    })).toBe(false);
  });
});
