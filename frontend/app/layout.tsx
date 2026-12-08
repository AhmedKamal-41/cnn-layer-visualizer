import type { Metadata } from 'next'
import Navbar from '@/components/Navbar'
import './globals.css'

export const metadata: Metadata = {
  title: 'CNN Lens: Grad-CAM & Feature Map Visualizer',
  description: 'Upload an image to visualize CNN feature maps and Grad-CAM heatmaps across popular models. Compare layers and predictions in seconds.',
  openGraph: {
    title: 'CNN Lens: Grad-CAM & Feature Map Visualizer',
    description: 'Upload an image to visualize CNN feature maps and Grad-CAM heatmaps across popular models. Compare layers and predictions in seconds.',
    url: 'https://convlens.com',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CNN Lens: Grad-CAM & Feature Map Visualizer',
    description: 'Upload an image to visualize CNN feature maps and Grad-CAM heatmaps across popular models. Compare layers and predictions in seconds.',
  },
  alternates: {
    canonical: 'https://convlens.com',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('convlens-appearance');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t}catch{}` }} />
      </head>
      <body className="antialiased">
        <Navbar />
        {children}
      </body>
    </html>
  )
}

