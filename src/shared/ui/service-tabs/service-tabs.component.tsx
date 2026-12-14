import React, { useState } from 'react';
import { Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import styles from './service-tabs.scss';

export interface ServiceTab {
  label: string;
  /** Rendered only while its tab is selected, so hidden services don't load or auto-refresh. */
  render: () => React.ReactNode;
}

interface ServiceTabsProps {
  tabs: ServiceTab[];
  ariaLabel: string;
}

/**
 * Top-level service switcher for pages with more than one queue (e.g. MCH: Triage · Consultation).
 * Equal-width brand tabs; each panel holds a full queue laid out exactly like the Triage page.
 */
const ServiceTabs: React.FC<ServiceTabsProps> = ({ tabs, ariaLabel }) => {
  const [selected, setSelected] = useState(0);

  return (
    <div className={styles.serviceTabs}>
      <Tabs selectedIndex={selected} onChange={({ selectedIndex }) => setSelected(selectedIndex)}>
        <TabList contained aria-label={ariaLabel}>
          {tabs.map((tab) => (
            <Tab key={tab.label}>{tab.label}</Tab>
          ))}
        </TabList>
        <TabPanels>
          {tabs.map((tab, i) => (
            <TabPanel key={tab.label}>{i === selected ? tab.render() : null}</TabPanel>
          ))}
        </TabPanels>
      </Tabs>
    </div>
  );
};

export default ServiceTabs;
