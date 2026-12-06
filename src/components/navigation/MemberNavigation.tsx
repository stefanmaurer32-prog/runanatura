import type { ComponentPropsWithoutRef } from 'react';
import styles from './member-navigation.module.css';

export function MemberNavigation({ className, ...props }: ComponentPropsWithoutRef<'nav'>) {
  return <nav {...props} className={[styles.navigation, className].filter(Boolean).join(' ')} />;
}

export const memberNavigationArea = styles.area;
export const memberNavigationItem = styles.item;
