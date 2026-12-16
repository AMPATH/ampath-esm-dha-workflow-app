import { Button, Link, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@carbon/react';
import React from 'react';
import { type FhirEncounter } from '../types';
import { formatDate } from '@openmrs/esm-framework';
import EmptyState from '../../shared/ui/empty-state/empty-state.component';
import { Hospital } from '@carbon/react/icons';
import Paginated from '../../shared/ui/paginated/paginated.component';
import { openDischargeSummary } from '../ward-discharge/open-discharge-summary';
interface DischargedListProps {
  dischargedEncounters: FhirEncounter[];
  refresh: () => void;
}
const DischargedList: React.FC<DischargedListProps> = ({ dischargedEncounters, refresh }) => {
  if (!dischargedEncounters || dischargedEncounters.length === 0) {
    return (
      <EmptyState
        icon={<Hospital size={20} />}
        title="No discharged patients"
        text="Patients appear here once they have been discharged."
      />
    );
  }
  const getPatientName = (display: string): string => {
    const splitString = display.split('(');
    let names = '';
    if (splitString.length > 0) {
      names = splitString[0];
    }
    return names;
  };
  const getPatientIdentifier = (display: string): string => {
    const splitString = display.split('(');
    let identifier = '';
    if (splitString.length > 1) {
      // "Name (ID: 123)" → "ID: 123", without the closing bracket
      identifier = splitString[1].replace(/\)\s*$/, '');
    }
    return identifier;
  };
  return (
    <>
      <Paginated items={dischargedEncounters}>
        {(pageRows, offset) => (
          <Table>
            <TableHead>
              <TableRow>
                <TableHeader>No</TableHeader>
                <TableHeader>Discharge Date</TableHeader>
                <TableHeader>Name</TableHeader>
                <TableHeader>Identifier</TableHeader>
                <TableHeader>Action</TableHeader>
              </TableRow>
            </TableHead>

            <TableBody>
              {pageRows.map((val, index) => {
                return (
                  <>
                    <TableRow key={val.id}>
                      <TableCell>{offset + index + 1}</TableCell>
                      <TableCell>{formatDate(new Date(val.period.start))}</TableCell>
                      <TableCell>
                        {val.subject.reference ? (
                          <Link href={`${window.spaBase}/patient/${val.subject.reference.split('/').pop()}/chart/`}>
                            {getPatientName(val.subject.display ?? '')}
                          </Link>
                        ) : (
                          getPatientName(val.subject.display ?? '')
                        )}
                      </TableCell>
                      <TableCell>{getPatientIdentifier(val.subject.display ?? '')}</TableCell>
                      <TableCell>
                        {val.subject.reference && (
                          <Button
                            kind="ghost"
                            size="sm"
                            onClick={() =>
                              openDischargeSummary({
                                patientUuid: val.subject.reference.split('/').pop(),
                                before: val.period.start,
                              })
                            }
                          >
                            View summary
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  </>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Paginated>
    </>
  );
};
export default DischargedList;
