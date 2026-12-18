import React, { useEffect, useMemo, useState } from 'react';
import { Button, ButtonSet, ComboBox, Form, InlineLoading, InlineNotification } from '@carbon/react';
import { Add, TrashCan } from '@carbon/react/icons';
import { showSnackbar, useSession, useVisit, Workspace2, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import {
  createBill,
  createBillLineItem,
  fetchBillableServices,
  fetchCashPoints,
  fetchCurrentDayPendingPatientBills,
} from '../../shared/services/billing.resource';
import { type BillableService, type CreateBillDto, type LineItem, type ServicePrice } from '../../shared/types';
import styles from './add-charge-items.scss';
import workspaceStyles from './adt-workspace.scss';

export interface AddChargeItemsWorkspaceProps {
  patientUuid: string;
  patientName?: string;
  /** Ward or bed the patient is in, shown under the title. */
  locationDisplay?: string;
  /** Called after the items are billed, e.g. to refresh the bill status column. */
  onSaved?: () => void;
}

type DraftItem = {
  id: string;
  service: BillableService | null;
  price: ServicePrice | null;
};

const newDraftItem = (): DraftItem => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  service: null,
  price: null,
});

const formatKes = (amount: number) =>
  `KES ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Adds charge items to the patient's pending bill for today, or opens a new bill at this location's cash point. */
const AddChargeItemsWorkspace: React.FC<Workspace2DefinitionProps<AddChargeItemsWorkspaceProps, object, object>> = ({
  closeWorkspace,
  workspaceProps,
}) => {
  const { patientUuid, patientName, locationDisplay, onSaved } = workspaceProps;
  const [services, setServices] = useState<BillableService[]>([]);
  const [isLoadingServices, setIsLoadingServices] = useState(true);
  const [servicesError, setServicesError] = useState<string | null>(null);
  const [items, setItems] = useState<DraftItem[]>([newDraftItem()]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { activeVisit } = useVisit(patientUuid);
  const { sessionLocation } = useSession();

  useEffect(() => {
    let cancelled = false;
    fetchBillableServices()
      .then((result) => !cancelled && setServices(result ?? []))
      .catch((error) => !cancelled && setServicesError(error?.message ?? 'Could not load billable services'))
      .finally(() => !cancelled && setIsLoadingServices(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const completeItems = useMemo(() => items.filter((i) => i.service && i.price), [items]);
  const total = useMemo(() => completeItems.reduce((sum, i) => sum + Number(i.price?.price ?? 0), 0), [completeItems]);
  const isDirty = items.some((i) => i.service || i.price);

  const updateItem = (id: string, change: Partial<DraftItem>) =>
    setItems((current) => current.map((row) => (row.id === id ? { ...row, ...change } : row)));
  const removeItem = (id: string) =>
    setItems((current) => (current.length > 1 ? current.filter((row) => row.id !== id) : [newDraftItem()]));

  const lineItems = (): LineItem[] =>
    completeItems
      .map((i) => ({
        quantity: 1,
        priceUuid: i.price?.uuid ?? '',
        status: (Number(i.price?.price ?? 0) === 0 ? 'PAID' : 'PENDING') as LineItem['status'],
      }))
      .filter((lineItem) => Boolean(lineItem.priceUuid));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!completeItems.length) {
      return;
    }
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const pendingBills = await fetchCurrentDayPendingPatientBills(patientUuid);
      if (pendingBills?.length) {
        await Promise.all(lineItems().map((lineItem) => createBillLineItem(pendingBills[0].uuid, lineItem)));
      } else {
        const cashPoints = await fetchCashPoints();
        const cashPoint = cashPoints.find((cp) => cp?.location?.uuid === sessionLocation?.uuid) ?? cashPoints?.[0];
        if (!cashPoint?.uuid) {
          throw new Error('No cash point is configured for this location');
        }
        const payload: CreateBillDto = {
          lineItems: lineItems(),
          cashPoint: cashPoint.uuid,
          patient: patientUuid,
          visit: activeVisit?.uuid ?? '',
          status: 'PENDING',
          payments: [],
        };
        await createBill(payload);
      }
      showSnackbar({
        kind: 'success',
        title: 'Charge items added',
        subtitle: `${completeItems.length} item${completeItems.length === 1 ? '' : 's'} added to the bill`,
      });
      onSaved?.();
      await closeWorkspace({ discardUnsavedChanges: true });
    } catch (error) {
      setSubmitError(error?.responseBody?.error?.message ?? error?.message ?? 'Failed to add the charge items');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Workspace2 title="Add charge items" hasUnsavedChanges={isDirty && !isSubmitting}>
      <Form className={workspaceStyles.form} onSubmit={handleSubmit}>
        <div className={workspaceStyles.body}>
          {patientName || locationDisplay ? (
            <p className={workspaceStyles.summary}>
              {patientName}
              {locationDisplay ? ` · ${locationDisplay}` : ''}
            </p>
          ) : null}

          {isLoadingServices ? (
            <InlineLoading description="Loading billable services…" />
          ) : servicesError ? (
            <InlineNotification
              kind="error"
              lowContrast
              hideCloseButton
              title="Could not load billable services"
              subtitle={servicesError}
            />
          ) : (
            <section className={styles.items} aria-label="Charge items">
              <div className={styles.itemsHeader} aria-hidden="true">
                <span>Service</span>
                <span>Price</span>
                <span className={styles.amountHeading}>Amount</span>
                <span />
              </div>
              {items.map((item, index) => (
                <div className={styles.itemRow} key={item.id}>
                  <ComboBox
                    id={`charge-service-${item.id}`}
                    titleText={<span className="cds--visually-hidden">{`Service ${index + 1}`}</span>}
                    placeholder="Search billable service"
                    items={services}
                    itemToString={(s: BillableService) => s?.name ?? ''}
                    selectedItem={item.service}
                    onChange={({ selectedItem }) => updateItem(item.id, { service: selectedItem ?? null, price: null })}
                  />
                  <ComboBox
                    id={`charge-price-${item.id}`}
                    titleText={<span className="cds--visually-hidden">{`Price ${index + 1}`}</span>}
                    placeholder={item.service ? 'Select price' : 'Select a service first'}
                    items={item.service?.servicePrices ?? []}
                    itemToString={(p: ServicePrice) => (p ? `${p.name} – ${formatKes(Number(p.price ?? 0))}` : '')}
                    selectedItem={item.price}
                    disabled={!item.service}
                    onChange={({ selectedItem }) => updateItem(item.id, { price: selectedItem ?? null })}
                  />
                  <span className={styles.amount}>{item.price ? formatKes(Number(item.price.price ?? 0)) : '–'}</span>
                  <Button
                    kind="ghost"
                    size="md"
                    hasIconOnly
                    renderIcon={TrashCan}
                    iconDescription={`Remove item ${index + 1}`}
                    tooltipPosition="left"
                    disabled={items.length === 1 && !item.service}
                    onClick={() => removeItem(item.id)}
                  />
                </div>
              ))}
              <div className={styles.itemsFooter}>
                <Button kind="ghost" size="sm" renderIcon={Add} onClick={() => setItems((c) => [...c, newDraftItem()])}>
                  Add line item
                </Button>
                <span className={styles.total}>
                  Total <strong>{formatKes(total)}</strong>
                </span>
              </div>
            </section>
          )}

          {submitError ? (
            <InlineNotification
              kind="error"
              lowContrast
              hideCloseButton
              title="The charge items were not added"
              subtitle={submitError}
            />
          ) : null}
        </div>
        <ButtonSet className={workspaceStyles.buttonSet}>
          <Button kind="secondary" onClick={() => void closeWorkspace()}>
            Cancel
          </Button>
          <Button kind="primary" type="submit" disabled={!completeItems.length || isSubmitting}>
            {isSubmitting
              ? 'Adding…'
              : completeItems.length
                ? `Add ${completeItems.length} charge item${completeItems.length === 1 ? '' : 's'}`
                : 'Add charge items'}
          </Button>
        </ButtonSet>
      </Form>
    </Workspace2>
  );
};

export default AddChargeItemsWorkspace;
