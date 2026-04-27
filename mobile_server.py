
import http.server
import socketserver
import socket
import subprocess
import sys
import ssl
import os

# 自动获取本机局域网IP
def get_local_ip():
    try:
        # 创建一个UDP套接字
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        # 连接到一个外部地址（不实际发送数据）
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except:
        # 如果上述方法失败，尝试获取主机名并解析
        try:
            hostname = socket.gethostname()
            ip = socket.gethostbyname(hostname)
            return ip
        except:
            return "127.0.0.1"

# 添加防火墙规则
def add_firewall_rule(port):
    try:
        # 检查是否已存在规则
        result = subprocess.run(
            ['netsh', 'advfirewall', 'firewall', 'show', 'rule', f'name=PythonServer{port}'],
            capture_output=True,
            text=True,
            encoding='utf-8',
            errors='ignore'
        )

        if 'No rules match' in result.stdout:
            # 添加入站规则
            subprocess.run([
                'netsh', 'advfirewall', 'firewall', 'add', 'rule',
                f'name=PythonServer{port}',
                'dir=in',
                'action=allow',
                'protocol=TCP',
                f'localport={port}'
            ], check=True)
            print(f"已添加防火墙规则，允许端口 {port} 的入站连接")
        else:
            print(f"防火墙规则已存在，端口 {port} 已允许")
    except subprocess.CalledProcessError as e:
        print(f"添加防火墙规则失败: {e}")
        print("请手动在Windows防火墙中允许Python的入站连接")

PORT = 8000
local_ip = get_local_ip()

class MyHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate')
        super().end_headers()

print("=" * 60)
print("智能语音翻译助手 - 移动端服务器")
print("=" * 60)
print(f"服务器运行在 https://0.0.0.0:{PORT}")
print(f"电脑访问: https://localhost:{PORT}")
print(f"手机访问: https://{local_ip}:{PORT}")
print("=" * 60)
print("重要提示:")
print("1. 确保手机和电脑连接到同一Wi-Fi网络")
print("2. 如果手机仍无法访问，请检查:")
print("   - Windows防火墙是否允许Python入站连接")
print("   - 路由器是否有AP隔离功能（需关闭）")
print("   - 手机浏览器是否输入了正确的IP地址")
print("=" * 60)

# 添加防火墙规则
add_firewall_rule(PORT)

# 生成自签名证书（如果不存在）
cert_file = 'server.crt'
key_file = 'server.key'

if not (os.path.exists(cert_file) and os.path.exists(key_file)):
    print("生成自签名SSL证书...")
    from cryptography import x509
    from cryptography.x509.oid import NameOID
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.backends import default_backend
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.hazmat.primitives import serialization
    import datetime
    
    # 生成私钥
    key = rsa.generate_private_key(
        public_exponent=65537,
        key_size=2048,
        backend=default_backend()
    )
    
    # 写入私钥文件
    with open(key_file, "wb") as f:
        f.write(key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.TraditionalOpenSSL,
            encryption_algorithm=serialization.NoEncryption()
        ))
    
    # 生成证书
    subject = issuer = x509.Name([
        x509.NameAttribute(NameOID.COUNTRY_NAME, u"CN"),
        x509.NameAttribute(NameOID.STATE_OR_PROVINCE_NAME, u"Beijing"),
        x509.NameAttribute(NameOID.LOCALITY_NAME, u"Beijing"),
        x509.NameAttribute(NameOID.ORGANIZATION_NAME, u"My Company"),
        x509.NameAttribute(NameOID.COMMON_NAME, u"localhost"),
    ])
    cert = x509.CertificateBuilder().subject_name(
        subject
    ).issuer_name(
        issuer
    ).public_key(
        key.public_key()
    ).serial_number(
        x509.random_serial_number()
    ).not_valid_before(
        datetime.datetime.utcnow()
    ).not_valid_after(
        datetime.datetime.utcnow() + datetime.timedelta(days=365)
    ).sign(key, hashes.SHA256(), default_backend())
    
    # 写入证书文件
    with open(cert_file, "wb") as f:
        f.write(cert.public_bytes(serialization.Encoding.PEM))
    
    print("SSL证书生成完成")

# 启动HTTPS服务器
try:
    # 检查证书文件是否存在
    if not os.path.exists(cert_file):
        print(f"错误: 找不到证书文件 {cert_file}")
        sys.exit(1)
    if not os.path.exists(key_file):
        print(f"错误: 找不到私钥文件 {key_file}")
        sys.exit(1)
    
    httpd = socketserver.TCPServer(("0.0.0.0", PORT), MyHTTPRequestHandler)
    httpd.socket = ssl.wrap_socket(
        httpd.socket, 
        certfile=cert_file, 
        keyfile=key_file, 
        server_side=True,
        ssl_version=ssl.PROTOCOL_TLS
    )
    print(f"\nHTTPS服务器已启动，按Ctrl+C可以停止服务器\n")
    httpd.serve_forever()
except OSError as e:
    if e.errno == 10048:  # 端口已被占用
        print(f"错误: 端口 {PORT} 已被占用，请关闭其他使用该端口的服务")
    else:
        print(f"服务器启动失败: {e}")
    sys.exit(1)
except ssl.SSLError as e:
    print(f"SSL错误: {e}")
    print("请尝试删除 server.crt 和 server.key 文件，然后重新启动服务器")
    sys.exit(1)
except KeyboardInterrupt:
    print("\n服务器已停止")
