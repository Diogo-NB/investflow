import { EAppErrorCode } from '@investflow/shared-domain';
import { CopomMeeting } from '../copom-meeting.vo';

describe('CopomMeeting', () => {
  it.each([1, 8])('accepts meeting %s of a year', (number) => {
    expect(CopomMeeting.create(number, 2027).value).toMatchObject({
      number,
      year: 2027,
    });
  });

  it.each([0, 9, 1.5])('refuses meeting %s of a year', (number) => {
    expect(CopomMeeting.create(number, 2027).error.code).toBe(
      EAppErrorCode.COPOM_MEETING_INVALID,
    );
    expect(() => CopomMeeting.of(number, 2027)).toThrow(
      expect.objectContaining({ code: EAppErrorCode.COPOM_MEETING_INVALID }),
    );
  });

  it('is followed by the next one of its year, up to the eighth', () => {
    expect(
      CopomMeeting.of(7, 2027).nextInYear?.equals(CopomMeeting.lastOf(2027)),
    ).toBe(true);
    expect(CopomMeeting.of(8, 2027).nextInYear).toBeNull();
    expect(CopomMeeting.lastOf(2027).number).toBe(8);
  });
});
