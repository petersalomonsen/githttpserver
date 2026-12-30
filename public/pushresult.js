// Read the server's answer to a push. libgit2's push reports success also when
// the server refused the update, for example in a pre-receive hook.

const decode = (bytes) => new TextDecoder().decode(bytes);

/** The payloads of git pkt-lines: four hex digits of length, then the data. */
function* packets(bytes) {
    let pos = 0;
    while (pos + 4 <= bytes.length) {
        const length = parseInt(decode(bytes.subarray(pos, pos + 4)), 16);
        if (Number.isNaN(length)) return;
        if (length > 4) yield bytes.subarray(pos + 4, pos + length);
        pos += Math.max(length, 4);
    }
}

/**
 * @param {Uint8Array} response body of the answer to POST git-receive-pack
 * @returns {string|null} why the push was refused, or null if it was accepted
 */
export function pushRefusal(response) {
    const report = [];
    const messages = [];
    for (const packet of packets(response)) {
        // side-band: 1 is the report (itself pkt-lines), 2 messages, 3 a fatal error
        if (packet[0] === 1) report.push(...packet.subarray(1));
        else if (packet[0] === 2 || packet[0] === 3) messages.push(...packet.subarray(1));
        if (packet[0] === 3) return decode(new Uint8Array(messages)).trim();
        // no side-band: the packets are the report
        if (packet[0] > 3) return refused([...packets(response)].map(decode), '');
    }
    return refused([...packets(new Uint8Array(report))].map(decode), decode(new Uint8Array(messages)).trim());
}

function refused(lines, message) {
    const reasons = lines.map(line => line.trim())
        .filter(line => line.startsWith('ng ') || (line.startsWith('unpack ') && line !== 'unpack ok'))
        .map(line => line.replace(/^ng (\S+) /, '$1: '));
    if (reasons.length === 0) return null;
    return message || [...new Set(reasons)].join('\n');
}
