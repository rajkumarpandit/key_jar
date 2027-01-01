import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseCardText } from './cardOcr.ts';

describe('parseCardText', () => {
  it('extracts credit card number, expiry, and network', () => {
    const sample = 'ICICI Bank\n4315 8117 3516 8009\nVALID THRU 02/32\nVISA';
    const parsed = parseCardText(sample, 'credit_card');
    assert.equal(parsed.idNumber, '4315811735168009');
    assert.equal(parsed.expiryDate, '2032-02-01');
    assert.equal(parsed.details.network, 'Visa');
  });

  it('extracts PAN number, names, and DOB', () => {
    const sample =
      'INCOME TAX DEPARTMENT\nGOVT. OF INDIA\nASHA SHARMA\nRAJ SHARMA\n05/06/1990\nABCDE1234F';
    const parsed = parseCardText(sample, 'pan');
    assert.equal(parsed.idNumber, 'ABCDE1234F');
    assert.equal(parsed.details.fullName, 'ASHA SHARMA');
    assert.equal(parsed.details.fathersName, 'RAJ SHARMA');
    assert.equal(parsed.details.dob, '1990-06-05');
  });

  it('ignores uppercase OCR noise when no PAN number or DOB is read', () => {
    assert.deepEqual(parseCardText('AW ERA NG', 'pan').details, {});
  });

  it('reads passport fields from their labels, whatever order the dates come in', () => {
    const sample = [
      'Country Code | Passport No',
      'IND',
      '/ Surname SANT',
      'N SHARMA 21234567',
      '/ Given Name(s)',
      'ASHA DEVI',
      'Date of Birth',
      '11/03/2020 10/03/2030',
      'Place of Birth',
      'N PUNE ,MAHARASHTRA',
      '/ Place of Issue',
      "Pasi Jom sed ' MUMBAI Ga Se",
      'F 05/06/1990',
    ].join('\n');
    const parsed = parseCardText(sample, 'passport');
    assert.equal(parsed.idNumber, 'Z1234567');
    assert.equal(parsed.issueDate, '2020-03-11');
    assert.equal(parsed.expiryDate, '2030-03-10');
    assert.deepEqual(parsed.details, {
      countryCode: 'IND',
      fullName: 'ASHA DEVI SHARMA',
      placeOfBirth: 'PUNE, MAHARASHTRA',
      placeOfIssue: 'MUMBAI',
      dob: '1990-06-05',
    });
  });

  it('falls back to the machine-readable line for the surname', () => {
    const sample = 'Given Name(s)\nASHA DEVI\n"<INDSHARMA<<\n';
    assert.equal(parseCardText(sample, 'passport').details.fullName, 'ASHA DEVI SHARMA');
  });

  it('treats two passport dates ten years apart as issue and expiry', () => {
    const parsed = parseCardText('11/03/2020 10/03/2030', 'passport');
    assert.equal(parsed.issueDate, '2020-03-11');
    assert.equal(parsed.expiryDate, '2030-03-10');
    assert.equal(parsed.details.dob, undefined);
  });

  it('rejects impossible dates read from an upside-down page', () => {
    const parsed = parseCardText('6202/60/52 6102/60/92 31/02/2020', 'driving_licence');
    assert.equal(parsed.issueDate, undefined);
    assert.equal(parsed.expiryDate, undefined);
    assert.equal(parsed.details.dob, undefined);
  });

  it('reads the Aadhaar back address and ignores its print date', () => {
    const sample = [
      'Print Date: 14/03/2022',
      'Address: C/O Asha Sharma, B 10203',
      'Green Apartment, Station Road,',
      'Pune, Maharashtra, 411001',
      '12345678 9012',
    ].join('\n');
    const parsed = parseCardText(sample, 'aadhaar');
    assert.equal(
      parsed.details.address,
      'C/O Asha Sharma, B 10203 Green Apartment, Station Road, Pune, Maharashtra, 411001',
    );
    assert.equal(parsed.details.dob, undefined);
    assert.equal(parsed.idNumber, '1234 5678 9012');
  });

  it('extracts Aadhaar number, DOB, and gender', () => {
    const sample = 'Government of India\nDOB: 05/06/1990\nFEMALE\n1234 5678 9012';
    const parsed = parseCardText(sample, 'aadhaar');
    assert.equal(parsed.idNumber, '1234 5678 9012');
    assert.equal(parsed.details.dob, '1990-06-05');
    assert.equal(parsed.details.gender, 'Female');
  });

  it('extracts Vehicle RC registration number and fuel', () => {
    const sample = 'REG NO : KA01AB1234\nREG.DATE 03-02-2025\nFUEL: PETROL\nREG/FC UPTO: 02-02-2040';
    const parsed = parseCardText(sample, 'vehicle_rc');
    assert.equal(parsed.idNumber, 'KA01AB1234');
    assert.equal(parsed.issueDate, '2025-02-03');
    assert.equal(parsed.expiryDate, '2040-02-02');
    assert.equal(parsed.details.fuelColour, 'Petrol');
  });
});
