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
  /** Optional: control the selected tab from the page (e.g. jump from Monthly to Daily). */
  selectedIndex?: number;
  onChange?: (index: number) => void;
}

/**
 * Top-level service switcher for pages with more than one queue (e.g. MCH: Triage · Consultation).
 * Equal-width brand tabs; each panel holds a full queue laid out exactly like the Triage page.
 */
const ServiceTabs: React.FC<ServiceTabsProps> = ({ tabs, ariaLabel, selectedIndex, onChange }) => {
  const [ownSelected, setOwnSelected] = useState(0);
  const selected = selectedIndex ?? ownSelected;
  const setSelected = (index: number) => {
    setOwnSelected(index);
    onChange?.(index);
  };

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
