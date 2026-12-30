import { pushRefusal } from './pushresult.js';

describe('push result', () => {
    const { expect } = chai;
    const pkt = (text) => (text.length + 4).toString(16).padStart(4, '0') + text;
    const bytes = (text) => new TextEncoder().encode(text);
    const report = (...lines) => lines.map(pkt).join('') + '0000';

    it('accepts a successful push', () => {
        expect(pushRefusal(bytes(pkt('\x01' + report('unpack ok\n', 'ok refs/heads/master\n')) + '0000'))).to.equal(null);
        expect(pushRefusal(bytes(report('unpack ok\n', 'ok refs/heads/master\n')))).to.equal(null);
    });
    it('does not mistake a message from the server for a refusal', () => {
        expect(pushRefusal(bytes(pkt('\x02ng is just a word\n') + pkt('\x01' + report('unpack ok\n', 'ok refs/heads/master\n')) + '0000'))).to.equal(null);
    });
    it('gives the message of the hook that refused', () => {
        const answer = pkt('\x02You are signed in as ') + pkt('\x02bob.near\n')
            + pkt('\x01' + report('unpack ok\n', 'ng refs/heads/master pre-receive hook declined\n')) + '0000';
        expect(pushRefusal(bytes(answer))).to.equal('You are signed in as bob.near');
    });
    it('gives the reason when there is no message', () => {
        const lines = report('unpack ok\n', 'ng refs/heads/master non-fast-forward\n');
        expect(pushRefusal(bytes(pkt('\x01' + lines) + '0000'))).to.equal('refs/heads/master: non-fast-forward');
        expect(pushRefusal(bytes(lines))).to.equal('refs/heads/master: non-fast-forward');
    });
    it('copes with an empty or unexpected answer', () => {
        expect(pushRefusal(new Uint8Array())).to.equal(null);
        expect(pushRefusal(bytes('<html>hello</html>'))).to.equal(null);
    });
});
