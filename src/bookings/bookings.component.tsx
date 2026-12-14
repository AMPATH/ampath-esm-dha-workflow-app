import { AppointmentsPictogram } from '@openmrs/esm-framework';
import React from 'react';
import { Calendar } from '@carbon/react/icons';
import DailyBookings from './daily/daily-bookings.component';
import styles from './bookings.component.scss';
import FacilityAndWorkerSlot from '../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import ServiceTabs from '../shared/ui/service-tabs/service-tabs.component';

/** Same layout as MCH: header, then Daily · Monthly tabs. */
const Bookings: React.FC = () => {
  return (
    <div className={styles.bookingsLayout}>
      <FacilityAndWorkerSlot title="Bookings" illustration={<AppointmentsPictogram />} />
      <ServiceTabs
        ariaLabel="Booking views"
        tabs={[
          { label: 'Daily', render: () => <DailyBookings /> },
          {
            label: 'Monthly',
            render: () => (
              <div className={styles.notice} role="status">
                <span className={styles.noticeIcon} aria-hidden>
                  <Calendar size={20} />
                </span>
                <p className={styles.noticeTitle}>Monthly bookings aren&apos;t available yet</p>
                <p className={styles.noticeText}>Use the Daily view to see bookings for a single date.</p>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
};

export default Bookings;
