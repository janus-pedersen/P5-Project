import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Joins class names, dropping falsy ones; a later Tailwind class wins over an earlier one for the same property. */
export const cn = (...classes: ClassValue[]) => twMerge(clsx(classes));
