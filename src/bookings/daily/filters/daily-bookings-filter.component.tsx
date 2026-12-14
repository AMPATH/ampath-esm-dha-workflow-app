import React, { useRef } from 'react';
import { Button, DatePicker, DatePickerInput, Dropdown, type OnChangeData } from '@carbon/react';
import styles from './daily-bookings-filter.component.scss';
import { type BookingFilter } from '../../types';
import { useSession } from '@openmrs/esm-framework';

/** Values sent to the server stay as they were; only what staff read is tidied. */
const DEPARTMENTS = [{ text: 'HIV' }, { text: 'CDM' }, { text: 'ONCOLOGY' }];
const DEPARTMENT_LABELS: Record<string, string> = { HIV: 'HIV', CDM: 'CDM', ONCOLOGY: 'Oncology' };

interface DailyBookingsFilterProps {
  filterSelected: (filters: BookingFilter) => void;
}
const DailyBookingsFilter: React.FC<DailyBookingsFilterProps> = ({ filterSelected }) => {
  // Today by default, so staff usually only need to pick a department.
  const today = useRef(new Date()).current;
  const dateRef = useRef<string>(today.toLocaleDateString('en-CA'));
  const departmentRef = useRef<string>();
  const session = useSession();
  const locationUuid = session.sessionLocation.uuid;
  const handleDateChange = (dateSelected: Date[]) => {
    dateRef.current = dateSelected?.[0] ? new Date(dateSelected[0]).toLocaleDateString('en-CA') : '';
  };
  const handleDepartmentChange = (selectedDept: OnChangeData<{ text: string }>) => {
    departmentRef.current = selectedDept.selectedItem.text;
  };
  const handeleGenerateFilters = () => {
    const filters: BookingFilter = {
      startDate: dateRef.current,
      department: departmentRef.current,
      locationUuids: locationUuid,
    };
    filterSelected(filters);
  };
  return (
    <>
      <div className={styles.filterLayout}>
        <div className={styles.filterRow}>
          <div className={styles.filterFormGroup}>
            <DatePicker
              datePickerType="single"
              locale="en"
              dateFormat="d/m/Y"
              value={today}
              onChange={handleDateChange}
              onClose={() => {}}
              onOpen={() => {}}
            >
              <DatePickerInput id="date-picker-single" labelText="Date" placeholder="dd/mm/yyyy" />
            </DatePicker>
          </div>
          <div className={styles.filterFormGroup}>
            <Dropdown
              id="department"
              invalidText="invalid selection"
              itemToString={(item) => (item ? (DEPARTMENT_LABELS[item.text] ?? item.text) : '')}
              onChange={handleDepartmentChange}
              items={DEPARTMENTS}
              label="Choose a department"
              titleText="Department"
              type="default"
              warnText=""
            />
          </div>
          <div className={styles.filterAction}>
            <Button kind="primary" size="md" onClick={handeleGenerateFilters}>
              Generate
            </Button>
          </div>
        </div>
      </div>
    </>
  );
};

export default DailyBookingsFilter;
