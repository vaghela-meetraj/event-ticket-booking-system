import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../../api/client';
import { eventsApi } from '../../api/events.api';
import type { EventDto } from '../../types/api';
import { AdminEventsPage } from '../AdminEventsPage';

vi.mock('../../api/events.api', () => ({
  eventsApi: {
    listUpcoming: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    addSeats: vi.fn(),
  },
}));

function makeEvent(overrides: Partial<EventDto> = {}): EventDto {
  const future = new Date(Date.now() + 7 * 86_400_000).toISOString();
  return {
    id: 'evt-1',
    eventCode: 'EVT-001',
    name: 'Tech Conference',
    venue: 'Grand Arena',
    category: 'conference',
    dateTime: future,
    ticketPrice: 120,
    seatsAvailable: 50,
    createdAt: future,
    updatedAt: future,
    ...overrides,
  };
}

function renderAdminPage() {
  return render(
    <MemoryRouter>
      <AdminEventsPage />
    </MemoryRouter>,
  );
}

describe('AdminEventsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads events and handles loading, error retry, and empty state', async () => {
    const user = userEvent.setup();
    vi.mocked(eventsApi.listUpcoming)
      .mockRejectedValueOnce(new ApiClientError(500, 'Load failed', 'SERVER_ERROR'))
      .mockResolvedValueOnce({ events: [] });

    renderAdminPage();
    expect(screen.getByRole('status')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Load failed');
    });

    await user.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText(/no upcoming events to manage/i)).toBeInTheDocument();
    });
  });

  it('validates and creates a new event, adding it to the list, and shows 409 conflict inside modal', async () => {
    const user = userEvent.setup();
    vi.mocked(eventsApi.listUpcoming).mockResolvedValue({ events: [] });
    const createdEvent = makeEvent({ id: 'evt-new', eventCode: 'EVT-NEW', name: 'Jazz Live' });
    vi.mocked(eventsApi.create)
      .mockRejectedValueOnce(new ApiClientError(409, "Event code 'EVT-NEW' already exists", 'CONFLICT'))
      .mockResolvedValueOnce({ event: createdEvent });

    renderAdminPage();
    await waitFor(() => {
      expect(screen.getByText(/no upcoming events to manage/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /create event/i }));
    const dialog = screen.getByRole('dialog');

    // Empty validation
    await user.click(within(dialog).getByRole('button', { name: /save event/i }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/event code/i);
    expect(eventsApi.create).not.toHaveBeenCalled();

    // Fill valid future form
    await user.type(within(dialog).getByLabelText(/event code/i), 'evt-new');
    await user.type(within(dialog).getByLabelText(/event name/i), 'Jazz Live');
    await user.type(within(dialog).getByLabelText(/venue/i), 'Blue Hall');
    await user.selectOptions(within(dialog).getByLabelText(/category/i), 'concert');
    const futureLocal = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 16);
    await user.clear(within(dialog).getByLabelText(/date & time/i));
    await user.type(within(dialog).getByLabelText(/date & time/i), futureLocal);
    await user.clear(within(dialog).getByLabelText(/ticket price/i));
    await user.type(within(dialog).getByLabelText(/ticket price/i), '45');
    await user.clear(within(dialog).getByLabelText(/seats available/i));
    await user.type(within(dialog).getByLabelText(/seats available/i), '80');

    // First attempt -> 409 conflict stays inside modal
    await user.click(within(dialog).getByRole('button', { name: /save event/i }));
    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent("Event code 'EVT-NEW' already exists");
    });

    // Second attempt -> succeeds
    await user.click(within(dialog).getByRole('button', { name: /save event/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('admin-event-row-evt-new')).toHaveTextContent('Jazz Live');
  });

  it('edits an existing event with totalCapacity, blocks capacity below confirmed bookings, and omits seatsAvailable', async () => {
    const user = userEvent.setup();
    const existing = makeEvent({
      id: 'evt-edit',
      name: 'Old Title',
      ticketPrice: 50,
      seatsAvailable: 10,
      confirmedBooked: 5,
    });
    vi.mocked(eventsApi.listUpcoming).mockResolvedValue({ events: [existing] });
    vi.mocked(eventsApi.update).mockResolvedValue({
      event: { ...existing, name: 'New Title', ticketPrice: 65, seatsAvailable: 55 },
    });

    renderAdminPage();
    await waitFor(() => {
      expect(screen.getByText('Old Title')).toBeInTheDocument();
    });

    await user.click(within(screen.getByTestId('admin-event-row-evt-edit')).getByRole('button', { name: /edit/i }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText(/ticket price \(₹\)/i)).toBeInTheDocument();
    const capacityInput = within(dialog).getByLabelText(/total capacity/i) as HTMLInputElement;
    expect(capacityInput.value).toBe('15');

    // Setting totalCapacity to 0 when 5 confirmed bookings exist must show exact minimum error
    await user.clear(capacityInput);
    await user.type(capacityInput, '0');
    await user.click(within(dialog).getByRole('button', { name: /save changes/i }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      /cannot reduce total capacity to 0 because 5 ticket\(s\) are already booked\. minimum capacity you can reduce to is 5\./i,
    );
    expect(eventsApi.update).not.toHaveBeenCalled();

    const nameInput = within(dialog).getByLabelText(/event name/i) as HTMLInputElement;
    expect(nameInput.value).toBe('Old Title');

    await user.clear(nameInput);
    await user.type(nameInput, 'New Title');
    const priceInput = within(dialog).getByLabelText(/ticket price/i);
    await user.clear(priceInput);
    await user.type(priceInput, '65');
    await user.clear(capacityInput);
    await user.type(capacityInput, '60');

    await user.click(within(dialog).getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(eventsApi.update).toHaveBeenCalledWith(
      'evt-edit',
      expect.objectContaining({ name: 'New Title', ticketPrice: 65, totalCapacity: 60 }),
    );
    expect(vi.mocked(eventsApi.update).mock.calls[0][1]).not.toHaveProperty('seatsAvailable');
    expect(screen.getByTestId('admin-event-row-evt-edit')).toHaveTextContent('New Title');
  });

  it('adds seats via presets or custom value, validates positive integers, and handles errors', async () => {
    const user = userEvent.setup();
    const existing = makeEvent({ id: 'evt-seats', seatsAvailable: 10 });
    vi.mocked(eventsApi.listUpcoming).mockResolvedValue({ events: [existing] });
    vi.mocked(eventsApi.addSeats)
      .mockRejectedValueOnce(new ApiClientError(400, 'Seats failed', 'BAD_REQUEST'))
      .mockResolvedValueOnce({ event: { ...existing, seatsAvailable: 60 } });

    renderAdminPage();
    await waitFor(() => {
      expect(screen.getByTestId('admin-event-row-evt-seats')).toBeInTheDocument();
    });

    await user.click(
      within(screen.getByTestId('admin-event-row-evt-seats')).getByRole('button', { name: /add seats/i }),
    );
    const dialog = screen.getByRole('dialog');

    const seatsInput = within(dialog).getByLabelText(/seats to add/i);
    await user.clear(seatsInput);
    await user.type(seatsInput, '0');
    await user.click(within(dialog).getByRole('button', { name: /confirm add seats/i }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/at least 1/i);

    await user.click(within(dialog).getByRole('button', { name: '+50' }));
    expect((seatsInput as HTMLInputElement).value).toBe('50');

    // First fails -> error in modal
    await user.click(within(dialog).getByRole('button', { name: /confirm add seats/i }));
    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent('Seats failed');
    });

    // Second succeeds -> updates seats
    await user.click(within(dialog).getByRole('button', { name: /confirm add seats/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(eventsApi.addSeats).toHaveBeenCalledWith('evt-seats', 50);
    expect(screen.getByTestId('admin-event-row-evt-seats')).toHaveTextContent('60');
  });

  it('prompts confirmation before deleting an event and surfaces 409 booking-conflict errors', async () => {
    const user = userEvent.setup();
    const evt1 = makeEvent({ id: 'evt-del-ok', name: 'Removable Event' });
    const evt2 = makeEvent({ id: 'evt-del-booked', name: 'Booked Event', eventCode: 'EVT-002' });
    vi.mocked(eventsApi.listUpcoming).mockResolvedValue({ events: [evt1, evt2] });
    vi.mocked(eventsApi.delete)
      .mockResolvedValueOnce({ message: 'Event deleted successfully' })
      .mockRejectedValueOnce(
        new ApiClientError(409, 'Cannot delete an event that has existing bookings', 'CONFLICT'),
      );

    renderAdminPage();
    await waitFor(() => {
      expect(screen.getByText('Removable Event')).toBeInTheDocument();
    });

    const row1 = screen.getByTestId('admin-event-row-evt-del-ok');
    await user.click(within(row1).getByRole('button', { name: /^delete$/i }));
    expect(eventsApi.delete).not.toHaveBeenCalled();

    await user.click(within(row1).getByRole('button', { name: /confirm delete/i }));
    await waitFor(() => {
      expect(screen.queryByTestId('admin-event-row-evt-del-ok')).not.toBeInTheDocument();
    });

    const row2 = screen.getByTestId('admin-event-row-evt-del-booked');
    await user.click(within(row2).getByRole('button', { name: /^delete$/i }));
    await user.click(within(row2).getByRole('button', { name: /confirm delete/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Cannot delete an event that has existing bookings',
      );
    });
    expect(screen.getByTestId('admin-event-row-evt-del-booked')).toBeInTheDocument();
  });

  it('allows creating an event with a custom category and preserves custom categories on edit', async () => {
    const user = userEvent.setup();
    vi.mocked(eventsApi.listUpcoming).mockResolvedValue({ events: [] });
    const createdCustom = makeEvent({
      id: 'evt-wk',
      eventCode: 'EVT-WK',
      name: 'Ceramic Craft',
      category: 'workshop',
    });
    vi.mocked(eventsApi.create).mockResolvedValue({ event: createdCustom });

    renderAdminPage();
    await waitFor(() => {
      expect(screen.getByText(/no upcoming events to manage/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /create event/i }));
    const dialog = screen.getByRole('dialog');

    await user.type(within(dialog).getByLabelText(/event code/i), 'EVT-WK');
    await user.type(within(dialog).getByLabelText(/event name/i), 'Ceramic Craft');
    await user.type(within(dialog).getByLabelText(/venue/i), 'Studio A');
    await user.selectOptions(within(dialog).getByLabelText(/^category$/i), '__custom__');

    const customCatInput = within(dialog).getByLabelText(/custom category/i);
    // Empty custom category validation
    await user.click(within(dialog).getByRole('button', { name: /save event/i }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/category/i);
    expect(eventsApi.create).not.toHaveBeenCalled();

    await user.type(customCatInput, '  Workshop  ');
    await user.click(within(dialog).getByRole('button', { name: /save event/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(eventsApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'workshop' }),
    );

    // Edit preserves custom category in dropdown
    await user.click(
      within(screen.getByTestId('admin-event-row-evt-wk')).getByRole('button', { name: /edit/i }),
    );
    const editDialog = screen.getByRole('dialog');
    expect((within(editDialog).getByLabelText(/^category$/i) as HTMLSelectElement).value).toBe(
      'workshop',
    );
  });

  it('toggles Show past events to load and badge historical events via includePast=true', async () => {
    const user = userEvent.setup();
    const upcomingEvt = makeEvent({ id: 'evt-up', name: 'Future Show' });
    const pastEvt = makeEvent({
      id: 'evt-past',
      eventCode: 'EVT-PAST',
      name: 'Archive Gala',
      dateTime: new Date(Date.now() - 86_400_000).toISOString(),
    });

    vi.mocked(eventsApi.listUpcoming)
      .mockResolvedValueOnce({ events: [upcomingEvt] })
      .mockResolvedValueOnce({ events: [pastEvt, upcomingEvt] })
      .mockResolvedValueOnce({ events: [upcomingEvt] });

    renderAdminPage();
    await waitFor(() => {
      expect(screen.getByText('Future Show')).toBeInTheDocument();
    });

    const toggle = screen.getByLabelText(/show past events/i) as HTMLInputElement;
    expect(toggle.checked).toBe(false);

    await user.click(toggle);
    await waitFor(() => {
      expect(screen.getByText('Archive Gala')).toBeInTheDocument();
    });
    expect(eventsApi.listUpcoming).toHaveBeenLastCalledWith({ includePast: true });
    expect(within(screen.getByTestId('admin-event-row-evt-past')).getByText(/^past$/i)).toBeInTheDocument();

    await user.click(toggle);
    await waitFor(() => {
      expect(screen.queryByText('Archive Gala')).not.toBeInTheDocument();
    });
  });
});
