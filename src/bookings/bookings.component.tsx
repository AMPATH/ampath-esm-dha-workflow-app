import { AppointmentsPictogram } from '@openmrs/esm-framework';
import React, { useRef, useState } from 'react';
import DailyBookings from './daily/daily-bookings.component';
import MonthlyBookings from './monthly/monthly-bookings.component';
import { type DailyBookingsStart } from './types';
import { createBookingsCache } from './bookings-cache';
import styles from './bookings.component.scss';
import FacilityAndWorkerSlot from '../shared/ui/facility-worker-slot/facility-worker.component-slot.component';
import ServiceTabs from '../shared/ui/service-tabs/service-tabs.component';

/** Same layout as MCH: header, then Daily · Monthly tabs. A Monthly count opens that day in Daily. */
const Bookings: React.FC = () => {
  const [tab, setTab] = useState(0);
  const [dailyStart, setDailyStart] = useState<DailyBookingsStart | null>(null);
  // Shared by Daily and Monthly until the user navigates away; not saved anywhere.
  const [department, setDepartment] = useState<string | null>(null);
  // Everything generated while the page is open; gone when the user navigates away.
  const cache = useRef(createBookingsCache()).current;

  return (
    <div className={styles.bookingsLayout}>
      <FacilityAndWorkerSlot title="Bookings" illustration={<AppointmentsPictogram />} />
      <ServiceTabs
        ariaLabel="Booking views"
        selectedIndex={tab}
        onChange={(index) => {
          setTab(index);
          // Leaving Daily drops the day opened from Monthly; the department stays.
          if (index !== 0) setDailyStart(null);
        }}
        tabs={[
          {
            label: 'Daily',
            // keyed so a new day from Monthly always starts a fresh Daily view
            render: () => (
              <DailyBookings
                key={JSON.stringify(dailyStart)}
                start={dailyStart}
                department={department}
                onDepartmentChange={setDepartment}
                cache={cache}
              />
            ),
          },
          {
            label: 'Monthly',
            render: () => (
              <MonthlyBookings
                cache={cache}
                department={department}
                onDepartmentChange={setDepartment}
                onOpenDay={(start) => {
                  setDailyStart(start);
                  setDepartment(start.department);
                  setTab(0);
                }}
              />
            ),
          },
        ]}
      />
    </div>
  );
};

export default Bookings;
