const http = require('http');

function request(options, data) {
    return new Promise((resolve, reject) => {
        const req = http.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                const response = {
                    statusCode: res.statusCode,
                    headers: res.headers,
                    body: body
                };
                resolve(response);
            });
        });
        req.on('error', reject);
        if (data) req.write(data);
        req.end();
    });
}

async function test() {
    console.log("Starting duplicate room test...");

    // 1. Login as Admin
    const loginData = JSON.stringify({ username: 'admin', password: 'admin123' });
    const loginRes = await request({
        hostname: 'localhost',
        port: 3000,
        path: '/auth/login',
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Content-Length': loginData.length
        }
    }, loginData);

    if (loginRes.statusCode !== 200) {
        console.error("Login Failed:", loginRes.body);
        return;
    }

    const cookie = loginRes.headers['set-cookie'];
    console.log("Logged in as Admin.");

    // 2. Create a Room with a Unique Name (Timestamped to be safe)
    const roomName = "Test Room " + Date.now();
    const roomData = JSON.stringify({
        name: roomName,
        type: "Deluxe",
        price: 200
    });

    console.log(`Creating first room: ${roomName}`);
    const createRes1 = await request({
        hostname: 'localhost',
        port: 3000,
        path: '/rooms',
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Content-Length': roomData.length,
            'Cookie': cookie
        }
    }, roomData);

    console.log("Create Room 1 Status:", createRes1.statusCode);
    if (createRes1.statusCode !== 201) {
        console.error("Failed to create first room:", createRes1.body);
        return;
    }

    // 3. Try to Create the SAME Room again
    console.log(`Attempting to create DUPLICATE room: ${roomName}`);
    const createRes2 = await request({
        hostname: 'localhost',
        port: 3000,
        path: '/rooms',
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Content-Length': roomData.length,
            'Cookie': cookie
        }
    }, roomData);

    console.log("Create Room 2 Status:", createRes2.statusCode);
    console.log("Create Room 2 Body:", createRes2.body);

    if (createRes2.statusCode === 409) {
        console.log("SUCCESS: Duplicate room creation rejected.");
    } else {
        console.error("FAILURE: Duplicate room creation NOT rejected as expected.");
    }
}

test().catch(console.error);
