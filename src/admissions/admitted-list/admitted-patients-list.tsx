import React, { useState } from 'react';
import {
  Link,
  OverflowMenu,
  OverflowMenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { type BedLayout } from '../types';
import BedSwapModal from '../modal/bed-swap/bed-swap.modal';
import { launchWorkspace2, openmrsFetch, restBaseUrl, useConfig, useSession } from '@openmrs/esm-framework';
import { type ConfigObject } from '../../config-schema';
import { getPatientByUuid } from '../admissions.resource';
import EmptyState from '../../shared/ui/empty-state/empty-state.component';
import { Hospital } from '@carbon/react/icons';
import Paginated from '../../shared/ui/paginated/paginated.component';
import { followUpFormsForEncounter } from '../ward-discharge/discharge-form.logic';

interface AdmittedPatientsListProps {
  admittedPatientsData: BedLayout[];
  refresh: () => void;
}

const AdmittedPatientsList: React.FC<AdmittedPatientsListProps> = ({ admittedPatientsData, refresh }) => {
  const [showBedSwapModal, setShowBedSwapModal] = useState<boolean>(false);
  const [selectedLayout, setSelectedLayout] = useState<any>();
  const { maternityDischargeFormUuid, wardDischarge } = useConfig<ConfigObject>();
  const session = useSession();

  if (!admittedPatientsData) {
    return <EmptyState icon={<Hospital size={20} />} title="No admitted patients" />;
  }
  const handleTransferRequest = (layout: BedLayout) => {
    setSelectedLayout(layout);
  };
  const handleBedSwapRequest = (layout: BedLayout) => {
    setSelectedLayout(layout);
    setShowBedSwapModal(true);
  };
  const handleDischargeRequest = async (layout: any) => {
    setSelectedLayout(layout);

    if (!layout) {
      console.error('Layout is null');
      return;
    }

    const patientUuid = layout.patientUuid || layout.uuid;
    if (!patientUuid) {
      console.error('No patientUuid', layout);
      return;
    }

    try {
      const patientData = await getPatientByUuid(patientUuid);
      await launchWorkspace2(
        'admissions-form-entry',
        {
          workspaceTitle: 'Maternity Discharge Form',
          formUuid: maternityDischargeFormUuid,
          patientUuid,
        },
        {
          patient: patientData,
          patientUuid,
        },
      );
    } catch (error) {
      console.error('Failed to fetch patient data:', error);
    }
  };
  const handleGeneralDischargeRequest = async (layout: any) => {
    setSelectedLayout(layout);

    if (!layout) {
      console.error('Layout is null');
      return;
    }

    const patientUuid = layout.patientUuid || layout.uuid;
    if (!patientUuid) {
      console.error('No patientUuid', layout);
      return;
    }

    if (wardDischarge.form.useNativeForm) {
      await launchWorkspace2(
        'ward-discharge-form',
        {
          patientUuid,
          locationUuid: session.sessionLocation?.uuid,
          locationDisplay: session.sessionLocation?.display,
          bedNumber: layout.bedNumber,
          onSaved: refresh,
        },
        { patientUuid },
      );
      return;
    }

    try {
      const patientData = await getPatientByUuid(patientUuid);

      const handleGeneralDischargePostResponse = async (response: any) => {
        const savedEncounter = response?.data ?? response;
        const encounterUuid = savedEncounter?.uuid;
        let encounterWithObs = savedEncounter;

        if (encounterUuid) {
          try {
            const result = await openmrsFetch(`${restBaseUrl}/encounter/${encounterUuid}?v=full`);
            encounterWithObs = result?.data ?? savedEncounter;
          } catch (error) {
            console.error('Failed to load saved discharge encounter:', error);
          }
        }

        for (const followUp of followUpFormsForEncounter(encounterWithObs, wardDischarge)) {
          await launchWorkspace2(
            'admissions-form-entry',
            {
              workspaceTitle: followUp.workspaceTitle,
              formUuid: followUp.formUuid,
              patientUuid,
            },
            {
              patient: patientData,
              patientUuid,
            },
          );
        }
      };

      await launchWorkspace2(
        'admissions-form-entry',
        {
          workspaceTitle: 'POC Inpatient Discharge Form v1.0',
          formUuid: wardDischarge.form.formUuid,
          patientUuid,
          handlePostResponse: handleGeneralDischargePostResponse,
        },
        {
          patient: patientData,
          patientUuid,
        },
      );
    } catch (error) {
      console.error('Failed to fetch patient data:', error);
    }
  };
  const handleBedSwapModalClose = () => {
    setShowBedSwapModal(false);
    refresh();
  };

  const rows =
    admittedPatientsData?.flatMap((layout) =>
      (layout.patients ?? []).map((patient) => ({
        key: `${layout.bedUuid}-${patient.uuid}`,
        bedNumber: layout.bedNumber,
        bedId: layout.bedId,
        status: layout.status,
        location: layout.location,
        name: patient.person.display,
        gender: patient.person.gender,
        age: patient.person.age,
        identifier: patient.identifiers?.[0]?.identifier ?? 'N/A',
        person: patient.person,
        patientUuid: patient.uuid,
        patient: patient,
      })),
    ) ?? [];

  if (!rows.length) {
    return (
      <EmptyState
        icon={<Hospital size={20} />}
        title="No admitted patients"
        text="Patients appear here once they are admitted to a bed."
      />
    );
  }

  return (
    <>
      <Paginated items={rows}>
        {(pageRows, offset) => (
          <Table>
            <TableHead>
              <TableRow>
                <TableHeader>No</TableHeader>
                <TableHeader>Bed No</TableHeader>
                <TableHeader>Patient Name</TableHeader>
                <TableHeader>Gender</TableHeader>
                <TableHeader>Age</TableHeader>
                <TableHeader>Identifier</TableHeader>
                <TableHeader>Status</TableHeader>
                <TableHeader>Location</TableHeader>
                <TableHeader>Action</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {pageRows.map((row, index) => (
                <TableRow key={row.key}>
                  <TableCell>{offset + index + 1}</TableCell>
                  <TableCell>{row.bedNumber}</TableCell>
                  <TableCell>
                    {row.patientUuid ? (
                      <Link href={`${window.spaBase}/patient/${row.patientUuid}/chart/`}>{row.name}</Link>
                    ) : (
                      row.name
                    )}
                  </TableCell>
                  <TableCell>{row.gender}</TableCell>
                  <TableCell>{row.age}</TableCell>
                  <TableCell>{row.identifier}</TableCell>
                  <TableCell>{row.status}</TableCell>
                  <TableCell>{row.location}</TableCell>
                  <TableCell>
                    <>
                      <OverflowMenu
                        aria-label="Patient actions"
                        iconDescription="Patient actions"
                        size="sm"
                        flipped
                        direction="top"
                        menuOptionsClass="admissions-action-menu"
                      >
                        <OverflowMenuItem itemText="Transfer" onClick={() => handleTransferRequest(row as any)} />
                        <OverflowMenuItem itemText="Bed Swap" onClick={() => handleBedSwapRequest(row as any)} />
                        <OverflowMenuItem
                          itemText="Fill General Discharge Form"
                          onClick={() => handleGeneralDischargeRequest(row as any)}
                        />
                      </OverflowMenu>
                    </>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Paginated>
    </>
  );
};

/*

 {showBedSwapModal && selectedLayout ? (
        <>
          <BedSwapModal
            open={showBedSwapModal}
            onModalClose={handleBedSwapModalClose}
            onSuccessfullBedSwap={handleBedSwapModalClose}
            disposition={null}
            person={selectedLayout.person}
            bedLayouts={admittedPatientsData}
          />
        </>
      ) : (
        <></>
      )}


*/

export default AdmittedPatientsList;
