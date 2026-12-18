import { XMLParser } from 'fast-xml-parser';
import { BillerProtocolError } from '../../../domain/biller-errors';

export interface SoapFault {
  code: string;
  message: string;
}

export interface SoapReply {
  fault: SoapFault | null;
  body: Record<string, unknown>;
}

const parser = new XMLParser({
  removeNSPrefix: true,
  parseTagValue: false,
  ignoreAttributes: true,
});

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildEnvelope(
  operation: string,
  fields: Record<string, string>,
): string {
  const inner = Object.entries(fields)
    .map(([name, value]) => `<${name}>${escapeXml(value)}</${name}>`)
    .join('');
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">' +
    `<soap:Body><${operation}>${inner}</${operation}></soap:Body>` +
    '</soap:Envelope>'
  );
}

export function parseEnvelope(xml: string, operation: string): SoapReply {
  let document: Record<string, unknown>;
  try {
    document = parser.parse(xml) as Record<string, unknown>;
  } catch {
    throw new BillerProtocolError('AquaCo returned a body that is not XML');
  }
  const envelope = document['Envelope'] as Record<string, unknown> | undefined;
  const body = envelope?.['Body'] as Record<string, unknown> | undefined;
  if (!body) throw new BillerProtocolError('AquaCo reply has no SOAP body');
  const fault = body['Fault'] as Record<string, unknown> | undefined;
  if (fault) {
    return {
      fault: {
        code: String(fault['FaultCode'] ?? 'UNKNOWN'),
        message: String(fault['FaultString'] ?? ''),
      },
      body: {},
    };
  }
  const response = body[`${operation}Response`];
  if (response === undefined) {
    throw new BillerProtocolError(`AquaCo reply has no ${operation}Response`);
  }
  const content =
    typeof response === 'object' && response !== null
      ? (response as Record<string, unknown>)
      : {};
  return { fault: null, body: content };
}
