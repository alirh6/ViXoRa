// src/layouts/dashboard/dashboardLayout.js

import { escapeHtml } from '../../utilities/dom-utils.js';

export function createDashboardLayout (ct) {
  let outlet = null
  const ctx = ct

  function render () {
    return /*html*/`
      <div class="dashboardLayoutRoot">
        <header class="DLHeader">
          <section class="DLHeaderL-userInfo">
            ${DLHeaderUserInfoRender()}
          </section>

          <section class="DLHeader-middle"></section>

          <section class="DLHeader-right"></section>
        </header>


        <div class="outlet dashboardMain"></div>
      </div>

      
    `
  }

  function DLHeaderUserInfoRender () {
    const user = ctx?.user || {}
    const avatar = escapeHtml(user.avatar || '')

    return `

      <div class="wrapper1">
      <div class="DLHeaderL-userImgWrapper">
              ${avatar
                  ? `
                    <img class="DLHeaderL-userImg" src="${avatar}" alt="">
                  `
                  : `
                    <div class="DLHeaderL-guestImg">g</div>
                  `
              }
            </div>
            </div>

          <div class="wrapper2">
            <div class="DLHeaderL-nameWrapper">
              ${user.name
                  ? `
                    <span class="DLHeaderL-username">${escapeHtml(user.name)}</span>
                  `
                  : `
                    <span class="DLHeader-loginButNoName"></span>
                  `
              }
            </div>

            <div class="DLHeaderL-usernameWrapper">
              ${user.username
                  ? `
                    <span class="DLHeaderL-username">${escapeHtml(user.username)}</span>
                  `
                  : `
                    <span class="DLHeader-loginButNoName"></span>
                  `
              }
            </div>
            </div>

          <div class="wrapper3">
            <div class="DLHeaderL-emailWrapper">
              ${user.email
                  ? `
                    <span class="DLHeaderL-username">${escapeHtml(user.email)}</span>
                  `
                  : `
                    <span class="DLHeader-loginButNoName"></span>
                  `
              }
            </div>

            <div class="DLHeaderL-phoneNumberWrapper">
              ${user.phoneNumber
                  ? `
                    <span class="DLHeaderL-username">${escapeHtml(user.phoneNumber)}</span>
                  `
                  : `
                    <span class="DLHeader-loginButNoName"></span>
                  `
              }
            </div>
            </div>


            <div class="DLHeaderL-profileIsCompleteWrapper">
              ${user.profileIsComplete
                  ? `
                    <span class="DLHeader-loginButNoName"></span>
                  `
                  : `
                    <div class="DLHeaderL-profileCompletePage">takmile profile</div>
                  `
              }
            </div>
    `
  }


  function afterRender () {
    outlet = document.querySelector(".outlet")
  }

  function getOutlet () {
    return outlet
  }


  function destroy () {

  }

  return {
    render,
    afterRender,
    getOutlet,
    destroy
  }
}