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
    console.log("Starting backend test...");

    // 1. Login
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

    console.log("Login Status:", loginRes.statusCode);
    if (loginRes.statusCode !== 200) {
        console.log("Login Failed:", loginRes.body);
        return;
    }

    const cookie = loginRes.headers['set-cookie'];
    console.log("Cookie:", cookie);

    // 2. Get Tasks
    const getRes = await request({
        hostname: 'localhost',
        port: 3000,
        path: '/tasks',
        method: 'GET',
        headers: {
            'Cookie': cookie
        }
    });

    console.log("GET /tasks Status:", getRes.statusCode);
    // console.log("GET /tasks Body:", getRes.body); 

    if (getRes.statusCode !== 200) {
        console.error("GET TASKS FAILED with", getRes.statusCode);
        console.error(getRes.body);
    } else {
        console.log("GET Tasks Success. Count:", JSON.parse(getRes.body).length);
    }

    // 3. Create Task
    const taskData = JSON.stringify({
        description: "Test Task via Script",
        staff_id: "2", // Assuming staff id 2 exists (seeded staff)
        room_id: null,
        type: "MAINTENANCE"
    });

    // Check user 2 exists
    // actually seed creates 'staff' user. ID might be 2. 
    // Let's assume ID 2 is a staff or it will fail foreign key? 
    // wait, foreign key on users(id). 
    // Seed: admin (1), staff (2), john (3).

    const postRes = await request({
        hostname: 'localhost',
        port: 3000,
        path: '/tasks',
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Content-Length': taskData.length,
            'Cookie': cookie
        }
    }, taskData);

    console.log("POST /tasks Status:", postRes.statusCode);
    console.log("POST /tasks Body:", postRes.body);

}

test().catch(console.error);
