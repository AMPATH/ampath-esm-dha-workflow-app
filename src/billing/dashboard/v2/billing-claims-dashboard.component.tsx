import React, { useEffect, useState } from 'react';
import styles from './billing-claims-dashboard.component.scss';
import { DatePicker, DatePickerInput, Tab, TabList, TabPanel, TabPanels, Tabs, Tooltip } from '@carbon/react';
import { Information } from '@carbon/react/icons';
import { resetFacilityBillsFilters } from './facility-bills/facility-bills.component';
import { useSession, PaymentsDeskPictogram } from '@openmrs/esm-framework';
import PageHeader from '../../../shared/ui/page-header/page-header.component';
import ActiveVisits from './active-visits/active-visits.component';
import Clearance from './clearance/clearance.component';
import { billBalance, getPayableBills } from './cash-checklist/cash-checklist.resource';
import { getClearanceCounts } from '../../../shared/services/consultation-clearance.resource';
import PreauthorizationsTab from './preauth/preauthorizations-tab.component';
import AdmissionRequestsTab from './admissions/admission-requests-tab.component';
import FacilityBillsV3 from '../v3/facility-bills/facility-bills.component';
import ClaimsStatsDashboard from '../v3/claims-stats-dashboard/claims-stats-dashboard.component';
import Chart from '../../../dashboard/charts/chart.component';
import ClaimVisits from './claim-visits/claim-list/claim-visits.component';
interface billingClaimsDashboardProps {}

const today = () => new Date().toLocaleDateString('en-CA');

/* The dashboard's own tabs, in order. Named because the summary tiles navigate by index,
   and a bare number stopped saying which tab it meant once SHA claims was inserted in the
   middle of the row. */
const TAB_PENDING_CLEARANCE = 0;
const TAB_FACILITY_BILLS = 1;
const TAB_PREAUTHORIZATIONS = 3;
const TAB_ADMISSION_REQUESTS = 4;

/**
 * Which tabs have been opened, so a panel's content is rendered on the first visit to its
 * tab and then stays.
 *
 * Carbon renders every `TabPanel`, hidden ones included — it only sets `hidden` on the ones
 * that aren't selected. So all five panels used to start loading on the dashboard's first
 * paint whichever tab was open, and the two that cost the most (a claim preview per claim
 * for the bills tables, a preauth preview per claim for Preauthorizations) were what tripped
 * the HIE's rate limit before the user had asked to see either.
 *
 * Panels stay mounted once visited, which is the reason they were all left mounted to begin
 * with: FacilityBills keeps its selected patient, filters and fetched data while the user
 * moves between tabs.
 */
function useVisitedTabs(selectedTab: number): Set<number> {
  const [visited, setVisited] = useState<Set<number>>(() => new Set([selectedTab]));
  useEffect(() => {
    setVisited((prev) => (prev.has(selectedTab) ? prev : new Set(prev).add(selectedTab)));
  }, [selectedTab]);
  return visited;
}

/* What each tab is for, on the tab itself. They were paragraphs standing above the tables
   — three lines of standing copy on a page opened dozens of times a day, read once.
   Kept to two short sentences each: what the tab lists, then what you do there. A tooltip
   is capped at a few hundred pixels wide, so a paragraph in one becomes a tall column that
   runs off the screen rather than something anyone reads on the way past. */
const PENDING_HINT =
  'Visits that have started but are not in a service queue yet. Send each patient to triage, then mark their consultation fee paid to release them to be seen.';
const BILLS_HINT =
  'Bills settled at the cash point, for the selected date. Open a patient for the itemised bill, payments received and the balance outstanding.';
const CLAIMS_HINT =
  'SHA claims for the selected date, grouped by status. Open one to check its diagnoses, interventions and invoices, or to submit or close it.';
const PREAUTH_HINT =
  'Preauths for the selected date. Needs raise lists items still waiting for one; Status shows their live position at SHA and can resend doctor consent.';
const ADMISSIONS_HINT =
  'Patients a clinician has asked to admit at this facility. Admit one to a bed, or start the SHA claim for the inpatient visit it opens.';
const CHART_HINT = 'Charts showing daily, weekly and monthly claims summary';

/**
 * An explanation hung off a label — a tab's, or a summary tile's.
 *
 * A `title` prop on the `Tab` itself is dropped: Carbon spreads `rest` onto the button and
 * then sets `title: children` afterwards, so the tab's own label always wins. A `title` on
 * an inner span does work, but a native tooltip waits about a second before appearing,
 * which is long enough that people stop expecting one.
 *
 * So the hint is a Carbon `Tooltip` with its delay taken off. It nests inside the tab
 * because Carbon's Tooltip does not inject a trigger of its own — it clones event handlers
 * and aria attributes onto whatever child it is given, and notably not `tabIndex`, so the
 * icon stays inert and the tab keeps sole ownership of focus and keyboard handling. The same
 * holds against the button wrapping a summary tile: the icon takes no focus of its own, and
 * clicking it opens the tile, as clicking anywhere else on it does.
 *
 * `autoAlign` matters here: the tab list scrolls (`overflow-x: auto`), which would clip a
 * statically positioned bubble. Floating-ui places it outside that clipping context — the
 * same thing Carbon does for its own overflowing-tab-label tooltip.
 */
const Hint: React.FC<{ text: string }> = ({ text }) => (
  <Tooltip label={text} align="bottom" enterDelayMs={0} leaveDelayMs={0} autoAlign className={styles.tabHint}>
    <span className={styles.tabHintIcon}>
      <Information size={16} />
    </span>
  </Tooltip>
);

// The chosen filter date is held at module scope, not in component state alone, so it
// survives this dashboard unmounting and remounting while the user stays inside the
// billing route — opening a bill's invoice or the claim workspace and coming back.
// Deliberately not sessionStorage: a page reload should drop it and start on today.
let lastSelectedDate: string | null = null;
// Same reasoning for the open tab: opening a claim now navigates to the claim's own
// page, which unmounts this dashboard, and the breadcrumb back should return to the tab
// the claim was picked from rather than the first one.
let lastSelectedTab: number | null = null;

export function resetBillingDateFilter() {
  lastSelectedDate = null;
  lastSelectedTab = null;
  resetFacilityBillsFilters();
}

const BillingClaimsDashboard: React.FC<billingClaimsDashboardProps> = () => {
  const session = useSession();
  const locationUuid = session.sessionLocation?.uuid ?? '';
  const [billingDate, setBillingDate] = useState<string>(() => lastSelectedDate ?? today());
  const [, setAwaiting] = useState(0);
  const [, setCashDue] = useState(0);
  const [selectedTab, setSelectedTab] = useState(() => lastSelectedTab ?? 0);
  // Which sub-tab to open, with a nonce so repeat clicks still re-navigate.
  const [clearanceNav] = useState<{ key?: string; nonce: number }>({ nonce: 0 });
  const visitedTabs = useVisitedTabs(selectedTab);

  useEffect(() => {
    lastSelectedTab = selectedTab;
  }, [selectedTab]);

  useEffect(() => {
    if (locationUuid) {
      getClearanceCounts(locationUuid).then((c) => setAwaiting(c.awaiting));
    }
    getPayableBills(locationUuid).then((bills) => setCashDue(bills.filter((b) => billBalance(b) > 0).length));
  }, [locationUuid]);

  const handleDateChange = (value: string) => {
    const next = value || today();
    lastSelectedDate = next;
    setBillingDate(next);
  };

  return (
    <>
      <div className={styles.bcLayout}>
        {/* Same header as Triage: pictogram + title, facility status and health worker */}
        <PageHeader title="Billing & Claims" illustration={<PaymentsDeskPictogram />} />
        <div className={styles.bcClaimStatsRow}>
          <ClaimsStatsDashboard
            reportDate={billingDate}
            locationUuid={locationUuid}
            actions={
              <DatePicker
                className={styles.statsDate}
                datePickerType="single"
                dateFormat="Y-m-d"
                value={billingDate}
                maxDate={today()}
                onChange={(dates) => handleDateChange(dates?.[0] ? (dates[0] as Date).toLocaleDateString('en-CA') : '')}
              >
                <DatePickerInput id="billing-date" labelText="" placeholder="yyyy-mm-dd" size="sm" />
              </DatePicker>
            }
          />
        </div>

        <div className={styles.bcContent}>
          <div className={styles.bcContentTabs}>
            <Tabs selectedIndex={selectedTab} onChange={({ selectedIndex }) => setSelectedTab(selectedIndex)}>
              {/* Tab list hidden while a bill's details are open, but a visited panel stays
                  mounted so FacilityBills keeps its selected patient and fetched data.
                  See useVisitedTabs for why an unvisited one renders nothing. */}
              <TabList contained aria-label="Billing and claims" scrollDebounceWait={200}>
                <Tab>
                  Pending clearance
                  <Hint text={PENDING_HINT} />
                </Tab>
                <Tab>
                  Facility bills
                  <Hint text={BILLS_HINT} />
                </Tab>
                <Tab>
                  SHA claims
                  <Hint text={CLAIMS_HINT} />
                </Tab>
                <Tab>
                  Preauthorizations
                  <Hint text={PREAUTH_HINT} />
                </Tab>
                {/* <Tab>Preauth List</Tab> */}
                {/* <Tab>Claims</Tab> */}
                <Tab>
                  Admission Requests
                  <Hint text={ADMISSIONS_HINT} />
                </Tab>
                <Tab>
                  Charts
                  <Hint text={CHART_HINT} />
                </Tab>
              </TabList>
              <TabPanels>
                <TabPanel>
                  {visitedTabs.has(TAB_PENDING_CLEARANCE) && (
                    <Clearance
                      // The paragraph that introduced this list now hangs off the tab that
                      // opens it — see PENDING_HINT in Clearance.
                      pendingTab={<ActiveVisits date={billingDate} />}
                      initialTab={clearanceNav.key}
                      navNonce={clearanceNav.nonce}
                      date={billingDate}
                    />
                  )}
                </TabPanel>
                <TabPanel>
                  {visitedTabs.has(TAB_FACILITY_BILLS) && (
                    <FacilityBillsV3 locationUuid={locationUuid} billingDate={billingDate} />
                  )}
                </TabPanel>
                <TabPanel>
                  <ClaimVisits locationUuid={locationUuid} billingDate={billingDate} />
                </TabPanel>
                <TabPanel>
                  {visitedTabs.has(TAB_PREAUTHORIZATIONS) && (
                    <PreauthorizationsTab
                      locationUuid={locationUuid}
                      billingDate={billingDate}
                      onDateChange={handleDateChange}
                    />
                  )}
                </TabPanel>
                <TabPanel>
                  {/* This tab had no panel at all — five tabs against four panels, so
                      selecting it showed the preauth list or nothing depending on how
                      Carbon indexed them. */}
                  {visitedTabs.has(TAB_ADMISSION_REQUESTS) && <AdmissionRequestsTab locationUuid={locationUuid} />}
                </TabPanel>
                <TabPanel>
                  <Chart dashboardId="4b876667-307a-4458-a9cd-283331970ae1" />
                </TabPanel>
              </TabPanels>
            </Tabs>
          </div>
        </div>
      </div>
    </>
  );
};

export default BillingClaimsDashboard;
