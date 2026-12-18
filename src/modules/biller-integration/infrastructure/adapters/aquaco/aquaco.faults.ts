export interface AquaCoFaultMeaning {
  kind: 'REFUSAL' | 'NOT_FOUND' | 'INVALID_SUBSCRIBER' | 'TECHNICAL';
  message: string;
}

const FAULTS: Record<string, AquaCoFaultMeaning> = {
  'AQ-101': { kind: 'NOT_FOUND', message: 'The water account was not found' },
  'AQ-204': {
    kind: 'REFUSAL',
    message: 'The payment amount is higher than the water bill amount',
  },
  'AQ-301': {
    kind: 'INVALID_SUBSCRIBER',
    message: 'The water account is suspended',
  },
  'AQ-500': {
    kind: 'TECHNICAL',
    message: 'The water company had an internal error',
  },
};

export function describeAquaCoFault(code: string): AquaCoFaultMeaning {
  return (
    FAULTS[code] ?? {
      kind: 'TECHNICAL',
      message: `Unrecognised water company error ${code}`,
    }
  );
}
