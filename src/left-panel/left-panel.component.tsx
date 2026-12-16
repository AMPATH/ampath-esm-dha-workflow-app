import React from 'react';
import { SideNav } from '@carbon/react';
import { ExtensionSlot, isDesktop, useLayoutType } from '@openmrs/esm-framework';
import styles from './left-panel.scss';

const LeftPanel: React.FC = () => {
  const layout = useLayoutType();

  return (
    isDesktop(layout) && (
      <SideNav className={styles.leftPanel} expanded>
        <ExtensionSlot name="dha-workflow-slot" />
      </SideNav>
    )
  );
};

export default LeftPanel;
