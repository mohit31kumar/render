import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router-dom'
import { ApiError } from './api'
import { ThemeProvider } from './theme'
import { AuthProvider } from './auth'
import { router } from './router'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: (count, error) => count < 1 && (!(error instanceof ApiError) || error.status === 0 || error.status >= 500), refetchOnWindowFocus: false } },
})

export default function AppEntry() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider><AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider></ThemeProvider>
    </QueryClientProvider>
  )
}
