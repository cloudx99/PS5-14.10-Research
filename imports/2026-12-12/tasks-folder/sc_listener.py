import socket, time
s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
s.bind(('0.0.0.0', 9999))
s.listen(1)
print('Listening on port 9999...', flush=True)
while True:
    conn, addr = s.accept()
    data = conn.recv(1024)
    ts = time.strftime('%H:%M:%S')
    print(f'[{ts}] EXEC BEACON from {addr}: {data}', flush=True)
    conn.close()
