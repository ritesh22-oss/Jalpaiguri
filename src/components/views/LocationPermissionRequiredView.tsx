import React from 'react';
import { LocationVerificationPanel } from '../common/LocationVerificationPanel';
import type { ViewType } from '../../types';

export function LocationPermissionRequiredView(_props: { onNavigate: (view: ViewType) => void }) {
  return <LocationVerificationPanel mode="permission" />;
}
