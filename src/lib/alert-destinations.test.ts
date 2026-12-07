import {
  emailsFieldValue,
  isSlackWebhookUrl,
  normalizeAlertDestinations,
  parseAlertEmails,
} from './alert-destinations';

describe('alert destinations', () => {
  it.each([
    ['ops@lab.test, Tracker@Lab.Test; skip', ['ops@lab.test', 'tracker@lab.test']],
    [
      ['A@Ex.com', 'a@ex.com', 'bad', 'ok@x.io'],
      ['a@ex.com', 'ok@x.io'],
    ],
    ['', []],
    [null, []],
  ])('parseAlertEmails(%j)', (raw, expected) => {
    expect(parseAlertEmails(raw as never)).toEqual(expected);
  });

  it.each([
    ['https://hooks.slack.com/services/T/B/X', true],
    ['https://hooks.slack.com/services/T000/B000/XXX', true],
    ['', true],
    ['https://evil.example/hook', false],
    ['http://hooks.slack.com/services/T/B/X', false],
  ])('isSlackWebhookUrl(%s)', (url, ok) => {
    expect(isSlackWebhookUrl(url)).toBe(ok);
  });

  it('normalizes mixed payload shapes', () => {
    expect(
      normalizeAlertDestinations({
        slack_webhook_url: ' https://hooks.slack.com/services/T/B/1 ',
        emails: 'one@lab.test, two@lab.test',
        notify_broken_variables: 'off',
      })
    ).toEqual({
      slack_webhook_url: 'https://hooks.slack.com/services/T/B/1',
      emails: ['one@lab.test', 'two@lab.test'],
      notify_broken_variables: false,
    });
    expect(emailsFieldValue(['a@x.com', 'b@y.com'])).toBe('a@x.com, b@y.com');
  });
});
