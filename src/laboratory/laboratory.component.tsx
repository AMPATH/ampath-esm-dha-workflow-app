import React from 'react';
import { ExtensionSlot } from '@openmrs/esm-framework';

const LaboratoryComponent: React.FC = () => {
  
  return (
    <div>
      <ExtensionSlot name="laboratory-dashboard-slot" />
    </div>
  );
};

export default LaboratoryComponent;
