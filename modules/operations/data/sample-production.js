// Illustrative records only. These are never persisted or used for transactions.
export const sampleBatches = Object.freeze([
  { reference: 'PRD-001', product: 'Pandesal', detail: 'Classic breakfast rolls', quantity: 500, scheduled: '05:00 AM', status: 'Completed' },
  { reference: 'PRD-002', product: 'Spanish Bread', detail: 'Sweet butter-filled rolls', quantity: 240, scheduled: '06:30 AM', status: 'In progress' },
  { reference: 'PRD-003', product: 'Ensaymada', detail: 'Soft, cheese-topped brioche', quantity: 120, scheduled: '08:00 AM', status: 'Ready' },
  { reference: 'PRD-004', product: 'Pandesal', detail: 'Afternoon production batch', quantity: 400, scheduled: '10:00 AM', status: 'Ready' },
  { reference: 'PRD-005', product: 'Spanish Bread', detail: 'Afternoon production batch', quantity: 180, scheduled: '11:00 AM', status: 'On hold' },
]);
export const sampleShortage = Object.freeze({ ingredient: 'Bread flour', required: '25 kg', available: '15 kg', shortage: '10 kg', batch: 'PRD-005' });
