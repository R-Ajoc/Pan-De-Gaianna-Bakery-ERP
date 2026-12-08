import { filterProductionOrders, startBlocker } from '../data/production-orders-model.js';

export const orderStatusTones = {
  Ready: 'info',
  'In progress': 'warning',
  'On hold': 'danger',
  Completed: 'success',
  Cancelled: 'muted',
};

export function allMaterialsIssued(order) {
  return (
    order.materials.length > 0
    && order.materials.every(material => material.issued >= material.required)
  );
}

export function materialReceiptStatus(order) {
  if(order.automaticMaterials){
    if(order.deductionReference && ['In progress','Completed'].includes(order.status))return 'Deducted';
    if(allMaterialsIssued(order))return 'Previously allocated';
    return order.materials.length&&order.materials.every(line=>Number.isFinite(line.available)&&line.available+1e-8>=line.required)?'Available':'Shortage';
  }
  if (!allMaterialsIssued(order)) {
    return order.materials.some(material => material.issued > 0)
      ? 'Partially issued'
      : 'Awaiting issuance';
  }
  return order.receiptAcknowledged ? 'Acknowledged' : 'Awaiting acknowledgement';
}

export function orderNextAction(order) {
  if(order.progress)return order.progress.action;
  if (['Completed', 'Cancelled'].includes(order.status)) {
    return { type: 'none', label: '', reason: 'This order is closed.' };
  }
  if (order.status === 'In progress') {
    return { type: 'method', label: 'View method', reason: `Current stage: ${order.stage}.` };
  }
  if (order.cancellationRequest) {
    return { type: 'none', label: '', reason: 'Cancellation requested. Manager review is pending. The order has not been cancelled.' };
  }
  if (order.automaticMaterials) {
    const blocker=startBlocker(order);
    const short=!order.materials.length||order.materials.some(line=>!Number.isFinite(line.available)||line.available+1e-8<line.required);
    return blocker ? {type:short?'shortage':'overview',label:short?'Report shortage':'Review start checks',reason:blocker} : {type:'start',label:'Start production',reason:'Starting this batch automatically records its ingredient deduction.'};
  }
  if (!allMaterialsIssued(order)) {
    return { type: 'materials', label: 'Review materials', reason: 'Inventory must issue all required materials before production can start.' };
  }
  if (!order.receiptAcknowledged) {
    return { type: 'acknowledge', label: 'Acknowledge receipt', reason: 'All required materials are issued. Acknowledge receipt before starting production.' };
  }
  const blocker = startBlocker(order);
  if (blocker) {
    return { type: 'overview', label: 'Review start checks', reason: blocker };
  }
  return { type: 'start', label: 'Start production', reason: 'All start checks have passed.' };
}

export function filterOrderWorklist(
  orders,
  { query = '', date = '', status = '', view = 'today', today = '' } = {},
) {
  return filterProductionOrders(orders, { query, date, status })
    .filter(order => {
      if (view === 'today') {
        return order.date === today;
      }
      if (view === 'active') {
        return !['Completed', 'Cancelled'].includes(order.status);
      }
      return true;
    })
    .sort((first, second) => (
      first.date.localeCompare(second.date)
      || first.startTime.localeCompare(second.startTime)
      || first.reference.localeCompare(second.reference)
    ));
}
