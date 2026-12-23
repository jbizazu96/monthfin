import { currentLanguage, setPhoneLanguage, setRememberedLanguage, setStartLanguage } from '..';
import { readDeviceLanguage, writeDeviceLanguage } from '../deviceLanguage';

// A pretend file on the phone: its text, or null when there is no file.
let mockStored: string | null = null;
let mockBroken = false;
let mockWriteFails = false;

jest.mock('expo-file-system', () => ({
  Paths: { document: 'documents' },
  File: jest.fn().mockImplementation(() => {
    if (mockBroken) throw new Error('no file system');
    return {
      get exists() {
        return mockStored !== null;
      },
      textSync: () => mockStored ?? '',
      create: () => {
        mockStored = '';
      },
      delete: () => {
        mockStored = null;
      },
      write: (text: string) => {
        if (mockWriteFails) return Promise.reject(new Error('disk full'));
        mockStored = text;
        return Promise.resolve();
      },
    };
  }),
}));

beforeEach(() => {
  mockStored = null;
  mockBroken = false;
  mockWriteFails = false;
});

describe('language remembered on the phone', () => {
  it('writes, reads and forgets the pick', () => {
    expect(readDeviceLanguage()).toBeNull();
    writeDeviceLanguage('fr');
    expect(mockStored).toBe('fr');
    expect(readDeviceLanguage()).toBe('fr');
    writeDeviceLanguage('en');
    expect(readDeviceLanguage()).toBe('en');
    writeDeviceLanguage(null);
    expect(mockStored).toBeNull();
    writeDeviceLanguage(null);
    expect(readDeviceLanguage()).toBeNull();
  });

  it('ignores anything else in the file', () => {
    mockStored = ' es \n';
    expect(readDeviceLanguage()).toBeNull();
    mockStored = 'fr\n';
    expect(readDeviceLanguage()).toBe('fr');
  });

  it('never fails when the file can’t be used', async () => {
    mockBroken = true;
    expect(readDeviceLanguage()).toBeNull();
    expect(() => writeDeviceLanguage('fr')).not.toThrow();
    mockBroken = false;
    mockWriteFails = true;
    writeDeviceLanguage('fr');
    await Promise.resolve();
    expect(mockStored).toBe('');
  });

  it('is used when nobody has picked: account, then sign-in screen, then this phone, then the phone language', () => {
    setPhoneLanguage('fr-FR');
    setStartLanguage(null);
    setRememberedLanguage('en');
    expect(currentLanguage()).toBe('en');
    setStartLanguage('fr');
    expect(currentLanguage()).toBe('fr');
    setStartLanguage(null);
    setRememberedLanguage(null);
    expect(currentLanguage()).toBe('fr');
    setPhoneLanguage('en');
  });
});
