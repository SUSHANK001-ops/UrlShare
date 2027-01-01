'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import Uploder from './Uploder'
import Downloader from './Downloader'
import { Link2, Upload, Download } from 'lucide-react'

const Home = () => {
  const [activeTab, setActiveTab] = useState<'upload' | 'download'>('upload')

  return (
    <div className="flex min-h-screen flex-col">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-white/5 bg-[#09090b]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500 shadow-[0_0_20px_rgba(99,102,241,0.4)]">
              <Link2 className="h-4.5 w-4.5 text-white" strokeWidth={2.5} />
            </span>
            <span className="text-[15px] font-semibold tracking-tight text-white">UrlShare</span>
          </div>

          {/* Segmented nav */}
          <nav className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
            <button
              onClick={() => setActiveTab('upload')}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all sm:px-5 ${
                activeTab === 'upload'
                  ? 'bg-indigo-500 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Upload className="h-4 w-4" />
              Upload
            </button>
            <button
              onClick={() => setActiveTab('download')}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all sm:px-5 ${
                activeTab === 'download'
                  ? 'bg-indigo-500 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Download className="h-4 w-4" />
              Download
            </button>
          </nav>

          <Link
            href="/about"
            className="hidden text-sm font-medium text-zinc-400 transition-colors hover:text-white sm:block"
          >
            About
          </Link>
        </div>
      </header>

      {/* Content */}
      <main className="flex-1">
        {activeTab === 'upload' && <Uploder />}
        {activeTab === 'download' && <Downloader />}
      </main>

      {/* Footer */}
      <footer className="border-t border-white/5 py-10">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-white/5 border border-white/10">
                <Link2 className="h-3.5 w-3.5 text-indigo-400" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">UrlShare</p>
                <p className="text-xs text-zinc-500">Share any file with just a link.</p>
              </div>
            </div>
            <nav className="flex items-center gap-6 text-sm text-zinc-500">
              <Link href="/" className="transition-colors hover:text-zinc-300">Home</Link>
              <Link href="/about" className="transition-colors hover:text-zinc-300">About</Link>
              <a href="mailto:mail@sushanka.com.np" className="transition-colors hover:text-zinc-300">Contact</a>
            </nav>
          </div>
          <div className="mt-8 flex flex-col items-start justify-between gap-2 border-t border-white/5 pt-6 text-xs text-zinc-600 sm:flex-row sm:items-center">
            <p>&copy; {new Date().getFullYear()} UrlShare. All rights reserved.</p>
            <p>
              Made by{' '}
              <a
                href="https://sushanka.com.np"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-zinc-400 transition-colors hover:text-indigo-400"
              >
                Sushank
              </a>
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}

export default Home
