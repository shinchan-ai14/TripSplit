import { describe, it, expect } from 'vitest';
import {
  canChangeExpense,
  canEditTrip,
  canManageTrip,
  canOverrideParticipation,
  canRecordPayment,
  isActiveMember,
  isAdmin,
  type TripMembership,
} from '../permissions';

const admin: TripMembership = { user_id: 'aman', role: 'admin', status: 'active' };
const member: TripMembership = { user_id: 'riya', role: 'member', status: 'active' };
const leftAdmin: TripMembership = { user_id: 'karan', role: 'admin', status: 'left' };
const leftMember: TripMembership = { user_id: 'neha', role: 'member', status: 'left' };

describe('membership checks', () => {
  it('treats only people who have not left as active', () => {
    expect(isActiveMember(member)).toBe(true);
    expect(isActiveMember(leftMember)).toBe(false);
    expect(isActiveMember(null)).toBe(false);
    expect(isActiveMember(undefined)).toBe(false);
  });

  it('only counts admins who are still on the trip', () => {
    expect(isAdmin(admin)).toBe(true);
    expect(isAdmin(member)).toBe(false);
    expect(isAdmin(leftAdmin)).toBe(false);
  });
});

describe('editing the trip', () => {
  it('lets active members edit an open trip', () => {
    expect(canEditTrip(member, false)).toBe(true);
    expect(canEditTrip(admin, false)).toBe(true);
  });

  it('blocks everyone on a closed trip', () => {
    expect(canEditTrip(admin, true)).toBe(false);
    expect(canEditTrip(member, true)).toBe(false);
  });

  it('blocks people who have left', () => {
    expect(canEditTrip(leftMember, false)).toBe(false);
  });
});

describe('changing an expense', () => {
  it('allows the person who added it', () => {
    expect(canChangeExpense(member, 'riya', false)).toBe(true);
  });

  it('allows an admin to change anyone’s expense', () => {
    expect(canChangeExpense(admin, 'riya', false)).toBe(true);
  });

  it('blocks other members', () => {
    expect(canChangeExpense(member, 'aman', false)).toBe(false);
  });

  it('blocks the author once they have left, or once the trip is closed', () => {
    expect(canChangeExpense(leftMember, 'neha', false)).toBe(false);
    expect(canChangeExpense(member, 'riya', true)).toBe(false);
  });
});

describe('admin-only actions', () => {
  it('reserves settings and participation overrides for active admins', () => {
    expect(canManageTrip(admin)).toBe(true);
    expect(canManageTrip(member)).toBe(false);
    expect(canManageTrip(leftAdmin)).toBe(false);
    expect(canOverrideParticipation(admin)).toBe(true);
    expect(canOverrideParticipation(member)).toBe(false);
  });
});

describe('recording a payment', () => {
  it('allows the payer, the receiver and admins only', () => {
    expect(canRecordPayment(member, 'riya', 'aman')).toBe(true);
    expect(canRecordPayment(member, 'karan', 'riya')).toBe(true);
    expect(canRecordPayment(member, 'karan', 'aman')).toBe(false);
    expect(canRecordPayment(admin, 'karan', 'neha')).toBe(true);
    expect(canRecordPayment(null, 'karan', 'neha')).toBe(false);
  });

  it('still lets someone who left settle their own debt', () => {
    expect(canRecordPayment(leftMember, 'neha', 'aman')).toBe(true);
  });
});
