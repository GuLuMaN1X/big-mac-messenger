
'use client'

import { supabase } from '@/lib/supabase'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import type { ChatMember } from '@/types/chat'


// Получение чатов пользователя
const loadChats = async (userId: string) => {
  const { data: participants, error: participantsError } =
    await supabase
      .from('participants')
      .select('chat_id')
      .eq('user_id', userId)

  if (participantsError) {
    console.error('Ошибка получения участников:', participantsError)
    return []
  }

  const chatIds = (participants ?? []).map(item => item.chat_id)

  if (chatIds.length === 0) {
    return []
  }

  const { data: chats, error: chatsError } = await supabase
    .from('chats')
    .select('*')
    .in('id', chatIds)

  if (chatsError) {
    console.error('Ошибка получения чатов:', chatsError)
    return []
  }

  // Получаем участников общих чатов
  const { data: members, error: membersError } =
    await supabase.rpc('get_chat_members')
  console.log('Текущий пользователь:', userId)
  console.log('Все участники чатов:', members)

  if (membersError) {
    console.error('Ошибка получения профилей:', membersError)
    return chats ?? []
  }

  // Находим собеседника для каждого чата
  return (chats ?? []).map(chat => ({
    ...chat,
    otherUser: (members ?? []).find(
      (member: ChatMember) =>
        member.chat_id === chat.id &&
        member.user_id !== userId
    )
  }))
}

// Получение сообщений выбранного чата
const loadMessages = async (chatId: string) => {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('chat_id', chatId)
    .order('created_at', { ascending: true })

  if (error) {
    console.error('Ошибка загрузки сообщений:', error.message)
    return []
  }

  return data ?? []
}



export default function Home() {
  const router = useRouter()

  const [status, setStatus] = useState('Нажми кнопку для проверки')
  const [isChecking, setIsChecking] = useState(true)
  const [chats, setChats] = useState<Awaited<ReturnType<typeof loadChats>>>([])
  const [activeChatId, setActiveChatId] = useState<string | null>(null) //active chat
  const [messages, setMessages] = useState<Awaited<ReturnType<typeof loadMessages>>>([])
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [newMessage, setNewMessage] = useState('')
  //активный чат
  useEffect(() => {
    if (!activeChatId) {
      setMessages([])
      return
    }

    const getMessages = async () => {
      const chatMessages = await loadMessages(activeChatId)
      setMessages(chatMessages)
    }

    getMessages()
    const channel = supabase
      .channel(`chat-${activeChatId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `chat_id=eq.${activeChatId}`,
        },
        (payload) => {
          const newMessage = payload.new as Awaited<ReturnType<typeof loadMessages>>[number]

          setMessages((currentMessages) => {
            if (currentMessages.some((message) => message.id === newMessage.id)) {
              return currentMessages
            }

            return [...currentMessages, newMessage]
          })
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [activeChatId])

  // Проверка авторизации и загрузка чатов
  useEffect(() => {
    const checkUser = async () => {
      const { data: { user }, error } = await supabase.auth.getUser()

      if (error || !user) {
        router.replace('/login')
        return
      }
      setCurrentUserId(user.id)

      const userChats = await loadChats(user.id)
      setChats(userChats)

      setIsChecking(false)
    }

    checkUser()
  }, [router])

  // Проверка подключения к Supabase
  const checkConnection = async () => {
    setStatus('Проверяю...')

    const { data: { user }, error: userError } =
      await supabase.auth.getUser()

    if (userError) {
      if (userError.message === 'Auth session missing!') {
        console.log('Пользователь не авторизован')
        return
      }

      console.error('Ошибка получения пользователя:', userError.message)
      return
    }

    if (user) {
      console.log('Текущий пользователь:', user)
    } else {
      console.log('Пользователь не авторизован')
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('*')

    if (error) {
      console.error('Ошибка подключения:', error)
      setStatus(`❌ Ошибка: ${error.message}`)
    } else {
      console.log('✅ Подключено! Данные:', data)
      setStatus(`✅ Успех! Найдено записей: ${data?.length ?? 0}`)
    }
  }
  // Тест поиска пользователей
  const searchUsers = async (value: string) => {
    const query = value.trim()

    if (query.length < 2) {
      setSearchResults([])
      return
    }

    const { data, error } = await supabase.rpc('search_users', {
      search_text: query,
    })

    if (error) {
      console.error('Ошибка поиска:', error.message)
      alert(error.message)
      return
    }

    console.log('Результаты поиска:', data)
    setSearchResults(data ?? [])
  }
  // Создание тестового чата с shelly223
  const createChat = async (otherUserId: string) => {
    const { data, error } = await supabase.rpc(
      'create_chat_with_participant',
      {
        p_other_user_id: otherUserId,
      }
    )

    if (error) {
      console.error('Ошибка создания чата:', error.message)
      alert(error.message)
      return
    }

    console.log('Чат успешно создан! ID:', data)
    console.log('ID чата:', data)

    const { data: userData } = await supabase.auth.getUser()

    if (userData.user) {
      const updatedChats = await loadChats(userData.user.id)
      setChats(updatedChats)
    }

    alert('Чат успешно создан!')
  }
  //отправка сообщения
  const sendMessage = async () => {
    if (!newMessage.trim() || !activeChatId) return

    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return

    const { error } = await supabase
      .from('messages')
      .insert({
        chat_id: activeChatId,
        sender_id: user.id,
        content: newMessage.trim(),
      })

    if (error) {
      console.error('Ошибка отправки сообщения:', error.message)
      alert(error.message)
      return
    }

    setNewMessage('')
  }
  // Выход из аккаунта
  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut()

    if (error) {
      console.error('Ошибка выхода:', error.message)
      setStatus(`❌ Ошибка выхода: ${error.message}`)
      return
    }

    router.push('/login')
  }

  // Экран загрузки
  if (isChecking) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <p>Проверяем авторизацию...</p>
      </main>
    )
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24">
      <h1 className="text-2xl font-bold mb-4">
        Big Mac Messenger
      </h1>

      <div className="mt-6 w-full max-w-md">
        <h2 className="text-xl font-bold mb-3">
          Мои чаты
        </h2>

        <input
          type="text"
          placeholder="Поиск пользователей..."
          value={searchQuery}
          onChange={(e) => {
            const value = e.target.value
            setSearchQuery(value)
            searchUsers(value)
          }}
          className="w-full p-3 mb-4 rounded-lg bg-gray-800 text-white"
        />
        {searchResults.map((user) => (
          <div
            key={user.id}
            onClick={() => createChat(user.id)}
            className="p-3 mb-2 bg-gray-700 rounded-lg text-white cursor-pointer hover:bg-gray-600"
          >
            {user.username}
          </div>
        ))}

        {chats.length === 0 ? (
          <p>У тебя пока нет чатов</p>
        ) : (
          chats.map((chat) => (
            <div
              key={chat.id}
              onClick={() => setActiveChatId(chat.id)}
              className="p-4 mb-2 bg-gray-800 rounded-lg text-white cursor-pointer hover:bg-gray-700"
            >
              {chat.otherUser?.username ?? 'Неизвестный пользователь'}
            </div>
          ))
        )}
      </div>

      {activeChatId && (
        <div className="mt-4 p-4 bg-gray-900 rounded-lg text-white">
          <h3 className="text-lg font-bold mb-3">
            Переписка
          </h3>

          {messages.length === 0 ? (
            <p className="text-gray-400">
              Пока нет сообщений
            </p>
          ) : (
            messages.map((message) => {
              const isMyMessage = message.sender_id === currentUserId

              return (
                <div
                  key={message.id}
                  className={`flex mb-2 ${isMyMessage ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`p-3 rounded-lg text-white ${isMyMessage ? 'bg-blue-600' : 'bg-gray-700'
                      }`}
                  >
                    {message.content}
                  </div>
                </div>
              )
            })
          )}
        </div>
      )}

      <div className="flex gap-2 mt-4">
        <input
          type="text"
          value={newMessage}
          onChange={(e) => setNewMessage(e.target.value)}
          placeholder="Напиши сообщение..."
          className="flex-1 p-3 rounded-lg bg-gray-700 text-white"
        />

        <button
          onClick={sendMessage}
          className="px-4 py-3 bg-blue-600 text-white rounded-lg"
        >
          Отправить
        </button>
      </div>

      <button
        onClick={checkConnection}
        className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
      >
        Проверить подключение к Supabase
      </button>

      <button
        onClick={() => createChat('bfa800d2-6f68-474f-a946-a053b12d2c82')}
        className="mt-4 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition"
      >
        Создать тестовый чат
      </button>

      <button
        onClick={handleLogout}
        className="mt-4 px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition"
      >
        Выйти из аккаунта
      </button>

      <p className="mt-4 text-gray-400">{status}</p>
    </main>
  )
}
