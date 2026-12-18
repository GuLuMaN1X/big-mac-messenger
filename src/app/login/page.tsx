'use client';
import { supabase } from '@/lib/supabase'; // Импортируем готовый клиент
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');

  const handleAuth = async (type: 'login' | 'signup') => {
    if (type === 'signup') {
      if (!username.trim()) {
        alert('Введи никнейм!');
        return;
      }
      if (!/^[a-zA-Z0-9_]{3,20}$/.test(username.trim())) {
        alert('Никнейм должен содержать 3–20 символов: английские буквы, цифры или _');
        return;
      }
      if (password.length < 6) {
        alert('Пароль должен содержать минимум 6 символов!');
        return;
      }
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            username: username.trim(),
          },
        },
      });
      if (error) {
        if (error.message.includes('profiles_username_lower_unique')) {
          alert('Этот никнейм уже занят!');
        } else {
          alert(error.message);
        }
      } else {
        alert('Регистрация успешна! Теперь войди.');
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) alert(error.message);
      else {
        alert('Успешный вход!');
        router.push('/');
      }
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gray-900 text-white">
      <h1 className="text-2xl mb-4 font-bold">Big Mac Login</h1>
      <input
        type="text"
        placeholder="Никнейм"
        className="p-2 mb-2 rounded text-black w-64"
        onChange={(e) => setUsername(e.target.value)}
      />
      <input
        type="email"
        placeholder="Email"
        className="p-2 mb-2 rounded text-black w-64"
        onChange={(e) => setEmail(e.target.value)}
      />
      <input
        type="password"
        placeholder="Пароль"
        className="p-2 mb-4 rounded text-black w-64"
        onChange={(e) => setPassword(e.target.value)}
      />
      <div className="flex gap-4">
        <button onClick={() => handleAuth('login')} className="bg-blue-500 hover:bg-blue-600 p-2 rounded text-white font-bold">Войти</button>
        <button onClick={() => handleAuth('signup')} className="bg-green-500 hover:bg-green-600 p-2 rounded text-white font-bold">Регистрация</button>
      </div>
    </div>
  );
}