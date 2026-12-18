import { DomainEvent } from '../../../common/events/payment-events';

export abstract class EventPublisher {
  abstract publish(event: DomainEvent): Promise<void>;
}
