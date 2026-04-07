import React, { useState, useRef, useEffect } from 'react';
import { Camera, Shield, Mail, Lock, User, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';

const Auth = ({ onAuthSuccess }) => {
  const [isRegister, setIsRegister] = useState(false);
  
  // Forms
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  
  // Status
  const [faceImage, setFaceImage] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [strength, setStrength] = useState({ label: '', color: '' });

  // Webcam Refs
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const [isCameraActive, setIsCameraActive] = useState(false);

  // Strength Checker
  useEffect(() => {
    if (!password) {
      setStrength({ label: '', color: '' });
      return;
    }
    const hasLetters = /[a-zA-Z]/.test(password);
    const hasNumbers = /\d/.test(password);
    const hasUpper = /[A-Z]/.test(password);
    const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(password);
    
    if (password.length >= 8 && hasUpper && hasNumbers && hasSpecial) {
      setStrength({ label: 'Strong', color: '#22c55e' }); // Green
    } else if (password.length >= 6 && hasLetters && hasNumbers) {
      setStrength({ label: 'Medium', color: '#eab308' }); // Yellow
    } else {
      setStrength({ label: 'Weak', color: '#ef4444' }); // Red
    }
  }, [password]);

  // Handle Camera
  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      setIsCameraActive(true);
      setError('');
    } catch (err) {
      console.error("Camera Access Error:", err);
      setError('Unable to access camera. Please check permissions and secure connection (HTTPS/localhost).');
    }
  };

  useEffect(() => {
    if (isCameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [isCameraActive]);

  const stopCamera = () => {
    if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
    }
    setIsCameraActive(false);
  };

  const captureFace = () => {
    if (videoRef.current && canvasRef.current) {
      const context = canvasRef.current.getContext('2d');
      // Set canvas to video dims
      canvasRef.current.width = videoRef.current.videoWidth;
      canvasRef.current.height = videoRef.current.videoHeight;
      context.drawImage(videoRef.current, 0, 0, canvasRef.current.width, canvasRef.current.height);
      const dataUrl = canvasRef.current.toDataURL('image/jpeg');
      setFaceImage(dataUrl);
      stopCamera();
    }
  };

  const retake = () => {
    setFaceImage(null);
    startCamera();
  };

  // Submit Logic
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.endsWith('@gmail.com')) {
      setError('Email must end with @gmail.com');
      return;
    }

    if (isRegister && strength.label === 'Weak') {
      setError('Please use a stronger password.');
      return;
    }

    if (!faceImage) {
      setError('Face authentication capture is mandatory.');
      return;
    }

    setLoading(true);

    const endpoint = isRegister ? '/api/register' : '/api/login';
    const payload = {
        name: isRegister ? name : undefined,
        email,
        password,
        faceImage
    };

    try {
        const response = await fetch(`http://localhost:5000${endpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (response.ok) {
            if (isRegister) {
                // Auto switch to login
                setIsRegister(false);
                setFaceImage(null);
                setPassword('');
                setError('');
                alert('Registration successful! Please login with your new credentials and face.');
            } else {
                // Pass user up to App.jsx
                onAuthSuccess(data.user);
            }
        } else {
            setError(data.message || 'Authentication failed');
        }
    } catch (err) {
        setError('Network error. Is the server running?');
    }
    setLoading(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: '#0a102b', color: '#fff', alignItems: 'center', justifyContent: 'center' }}>
      
      <div style={{ padding: '32px', background: '#0d1b4b', borderRadius: '12px', border: '1px solid #1e2d7a', width: '400px', boxShadow: '0 10px 25px rgba(0,0,0,0.5)' }}>
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
            <Shield size={48} color='#4a6fff' style={{ marginBottom: '16px' }} />
            <h2 style={{ margin: 0, fontSize: '20px', letterSpacing: '1px' }}>Crime Intelligence System</h2>
            <p style={{ margin: '8px 0 0 0', color: '#a5b4fc', fontSize: '13px' }}>
                Secure {isRegister ? 'Portal Registration' : 'Agent Login'}
            </p>
        </div>

        {error && (
            <div style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid #ef4444', color: '#fca5a5', padding: '10px', borderRadius: '6px', fontSize: '13px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertCircle size={16} /> {error}
            </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {isRegister && (
                <div>
                   <label style={{ fontSize: '12px', color: '#a5b4fc', marginBottom: '6px', display: 'block' }}>FULL NAME</label>
                   <div style={{ position: 'relative' }}>
                       <User size={16} color="#a5b4fc" style={{ position: 'absolute', top: '10px', left: '10px' }} />
                       <input type="text" value={name} onChange={e => setName(e.target.value)} required style={{ width: '100%', padding: '10px 10px 10px 36px', background: '#162060', border: '1px solid #2a3d8f', color: '#fff', borderRadius: '6px', outline: 'none' }} placeholder="Inspector Suresh" />
                   </div>
                </div>
            )}

            <div>
                <label style={{ fontSize: '12px', color: '#a5b4fc', marginBottom: '6px', display: 'block' }}>EMAIL ADDRESS</label>
                <div style={{ position: 'relative' }}>
                    <Mail size={16} color="#a5b4fc" style={{ position: 'absolute', top: '10px', left: '10px' }} />
                    <input type="email" value={email} onChange={e => setEmail(e.target.value)} required style={{ width: '100%', padding: '10px 10px 10px 36px', background: '#162060', border: '1px solid #2a3d8f', color: '#fff', borderRadius: '6px', outline: 'none' }} placeholder="agent@gmail.com" />
                </div>
            </div>

            <div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                   <label style={{ fontSize: '12px', color: '#a5b4fc', marginBottom: '6px', display: 'block' }}>PASSWORD</label>
                   {isRegister && strength.label && (
                       <span style={{ fontSize: '10px', color: strength.color, fontWeight: 'bold' }}>{strength.label}</span>
                   )}
                </div>
                <div style={{ position: 'relative' }}>
                    <Lock size={16} color="#a5b4fc" style={{ position: 'absolute', top: '10px', left: '10px' }} />
                    <input type="password" value={password} onChange={e => setPassword(e.target.value)} required style={{ width: '100%', padding: '10px 10px 10px 36px', background: '#162060', border: '1px solid #2a3d8f', color: '#fff', borderRadius: '6px', outline: 'none' }} placeholder={isRegister ? "Minimum 6 chars..." : "********"} />
                </div>
            </div>

            {/* Webcam Section */}
            <div style={{ background: '#0a102b', border: '1px dashed #2a3d8f', borderRadius: '8px', padding: '16px', textAlign: 'center' }}>
                <label style={{ fontSize: '12px', color: '#a5b4fc', marginBottom: '12px', display: 'block' }}>{isRegister ? 'REGISTER FACE BIOMETRICS' : 'VERIFY FACE ID'}</label>
                
                {!faceImage && !isCameraActive && (
                    <button type="button" onClick={startCamera} style={{ background: 'transparent', border: '1px solid #4a6fff', color: '#4a6fff', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                        <Camera size={16} /> Open Web Camera
                    </button>
                )}

                {!faceImage && isCameraActive && (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                        <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', borderRadius: '6px', transform: 'scaleX(-1)', background: '#000' }} />
                        <button type="button" onClick={captureFace} style={{ background: '#4a6fff', border: 'none', color: '#fff', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px' }}>
                            Capture Face
                        </button>
                    </div>
                )}

                {faceImage && (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                        <div style={{ position: 'relative', width: '120px', height: '120px', borderRadius: '50%', overflow: 'hidden', border: '3px solid #22c55e' }}>
                            <img src={faceImage} alt="Captured face" style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }} />
                            <div style={{ position: 'absolute', bottom: '4px', right: '40px', background: '#22c55e', borderRadius: '50%', display: 'flex' }}><CheckCircle2 size={16} color="#000" /></div>
                        </div>
                        <span style={{ fontSize: '12px', color: '#22c55e', fontWeight: 'bold' }}>Face Captured Successfully!</span>
                        <button type="button" onClick={retake} style={{ background: 'transparent', border: 'none', color: '#a5b4fc', cursor: 'pointer', fontSize: '12px', textDecoration: 'underline' }}>
                            Retake Photo
                        </button>
                    </div>
                )}
                {/* Hidden canvas for image extraction */}
                <canvas ref={canvasRef} style={{ display: 'none' }} />
            </div>

            <button type="submit" disabled={loading} style={{ background: '#4a6fff', color: '#fff', padding: '12px', border: 'none', borderRadius: '6px', fontSize: '14px', fontWeight: 600, cursor: 'pointer', marginTop: '10px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
                {loading ? <Loader2 size={16} className="animate-spin" /> : (isRegister ? 'Register Account' : 'Login Securely')}
            </button>
        </form>

        <div style={{ textAlign: 'center', marginTop: '20px', fontSize: '12px', color: '#a5b4fc' }}>
            {isRegister ? (
                <>Already have an account? <span onClick={() => {setIsRegister(false); setError(''); setFaceImage(null);}} style={{ color: '#fff', cursor: 'pointer', textDecoration: 'underline' }}>Login here</span></>
            ) : (
                <>New to the system? <span onClick={() => {setIsRegister(true); setError(''); setFaceImage(null);}} style={{ color: '#fff', cursor: 'pointer', textDecoration: 'underline' }}>Register now</span></>
            )}
        </div>
      </div>
    </div>
  );
};

export default Auth;
