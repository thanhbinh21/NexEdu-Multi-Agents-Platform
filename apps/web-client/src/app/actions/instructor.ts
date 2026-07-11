'use server';

export * from './instructor/types';
export * from './instructor/requests';
export * from './instructor/courses';
export * from './instructor/curriculum';
export * from './instructor/media';
export * from './instructor/earnings';
export * from './instructor/profile';
export * from './instructor/transcript';
// Compatibility: some modules imported callApi from this file.
export { callApi } from '@/lib/api-client';
