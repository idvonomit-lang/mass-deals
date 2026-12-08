define(['jquery'], function ($) {
  'use strict';

  return function () {
    var self = this;

    var $panel = null;
    var $contactList = null;
    var pipelineId = null;
    var statusId = null;

    var lang = {
      load: 'Загрузить контакты',
      pipeline: 'Воронка',
      status: 'Этап',
      deal_name: 'Название сделки',
      create: 'Создать сделки',
      selected: 'выбрано',
      creating: 'Создаю сделки…',
      done: 'Создано сделок',
      nothing: 'Сначала отметьте нужные контакты',
      need_pipeline: 'Выберите воронку и этап',
      need_name: 'Введите название сделки'
    };

    function t(key) {
      var dict = self.i18n('app');
      return (dict && dict[key]) || lang[key];
    }

    function build(filters) {
      var filter = $.map(filters, function (v, k) {
        return encodeURIComponent(k) + '=' + encodeURIComponent(v);
      }).join('&');

      return $.ajax({
        url: '/private/api/v2/json/contacts/list?' + filter,
        type: 'GET',
        headers: { 'X-Requested-With': 'XMLHttpRequest' }
      });
    }

    function pipelines() {
      return $.ajax({
        url: '/private/api/v2/json/pipelines/list',
        type: 'GET',
        headers: { 'X-Requested-With': 'XMLHttpRequest' }
      });
    }

    function createDeals(deals) {
      return $.ajax({
        url: '/private/api/v2/json/leads/complex',
        type: 'POST',
        data: { leads_add: JSON.stringify(deals) },
        headers: { 'X-Requested-With': 'XMLHttpRequest' }
      });
    }

    function renderPanel(selected) {
      $panel.find('.mass-deals__count').text(
        selected.length + ' ' + t('selected')
      );

      var $wrap = $panel.find('.mass-deals__contacts');
      $wrap.empty();

      $.each(selected, function (i, c) {
        var name = c.name || c.partial_contact_name || ('#' + c.id);
        $('<div class="mass-deals__chip">')
          .attr('data-id', c.id)
          .text(name)
          .appendTo($wrap);
      });
    }

    function refreshSelected() {
      var selected = self.list_selected().selected || [];
      var ids = $.map(selected, function (c) { return c.id; });

      if (!ids.length) {
        renderPanel([]);
        return;
      }

      build({ ids: ids.join(',') }).done(function (data) {
        var phones = {};
        var emails = {};

        $.each(selected, function (i, c) {
          phones[c.id] = c.phones || [];
          emails[c.id] = c.emails || [];
        });

        var contacts = [];
        $.each((data && data.response && data.response.contacts) || [], function (i, c) {
          contacts.push({
            id: c.id,
            name: c.name,
            phones: phones[c.id] || [],
            emails: emails[c.id] || []
          });
        });

        renderPanel(contacts);
      }).fail(function () {
        renderPanel(selected);
      });
    }

    function collectGroup() {
      var $items = $panel.find('.mass-deals__contacts .mass-deals__chip');
      var group = [];
      $items.each(function () {
        group.push({
          id: $(this).attr('data-id'),
          name: $(this).text()
        });
      });
      return group;
    }

    function applyNameTemplate(name) {
      var s = (self.get_settings().deal_name_template || 'Сделка — {имя}');
      return s.replace(/\{имя\}/g, name).replace(/\{name\}/g, name);
    }

    function createMass() {
      var contacts = collectGroup();
      if (!contacts.length) {
        alert(t('nothing'));
        return;
      }
      if (!pipelineId || !statusId) {
        alert(t('need_pipeline'));
        return;
      }

      var raw = $.trim($panel.find('.mass-deals__deal-name').val());
      if (!raw) {
        alert(t('need_name'));
        return;
      }

      var leads = $.map(contacts, function (c) {
        return {
          name: raw.indexOf('{') >= 0 ? applyNameTemplate(c.name) : raw,
          pipeline_id: pipelineId,
          status_id: statusId,
          contacts_id: c.id
        };
      });

      var $btn = $panel.find('.mass-deals__create')
        .prop('disabled', true)
        .text(t('creating'));

      createDeals(leads).done(function () {
        $btn.text(t('done') + ': ' + leads.length);
        setTimeout(function () {
          $btn.prop('disabled', false).text(t('create'));
        }, 2500);
      }).fail(function () {
        $btn.prop('disabled', false).text(t('create'));
        alert('Ошибка создания сделок');
      });
    }

    function loadPipelines() {
      pipelines().done(function (data) {
        var pipes = (data && data.response &&
          data.response.pipelines && data.response.pipelines['_embedded']
          && data.response.pipelines['_embedded'].pipelines) || [];

        var $sel = $panel.find('.mass-deals__pipeline');
        $sel.empty().append('<option value="">' + t('pipeline') + '…</option>');
        $.each(pipes, function (i, p) {
          $('<option>').val(p.id).text(p.name).appendTo($sel);
        });
      });
    }

    function loadStatuses(pipeId) {
      pipelines().done(function (data) {
        var pipes = (data && data.response &&
          data.response.pipelines && data.response.pipelines['_embedded']
          && data.response.pipelines['_embedded'].pipelines) || [];

        var pipe = null;
        $.each(pipes, function (i, p) { if (String(p.id) === String(pipeId)) { pipe = p; } });
        if (!pipe) return;

        statusId = null;
        var $sel = $panel.find('.mass-deals__status');
        $sel.empty().append('<option value="">' + t('status') + '…</option>');
        $.each(pipe.statuses || [], function (i, s) {
          $('<option>').val(s.id).text(s.name).appendTo($sel);
        });
      });
    }

    this.callbacks = {
      render: function () {
        $panel = $('<div class="mass-deals">')
          .append('<div class="mass-deals__title"><b>' + t('title') + '</b></div>')
          .append('<div class="mass-deals__count">0 ' + t('selected') + '</div>')
          .append('<div class="mass-deals__contacts"></div>')
          .append('<div class="mass-deals__row">')
          .append('<div class="mass-deals__field">')
          .append('<label>' + t('deal_name') + '</label>')
          .append('<input type="text" class="mass-deals__deal-name" value="' +
            (self.get_settings().deal_name_template || 'Сделка — {имя}') + '">')
          .append('</div>')
          .append('<div class="mass-deals__field">')
          .append('<label>' + t('pipeline') + '</label>')
          .append('<select class="mass-deals__pipeline"></select>')
          .append('</div>')
          .append('<div class="mass-deals__field">')
          .append('<label>' + t('status') + '</label>')
          .append('<select class="mass-deals__status"></select>')
          .append('</div>')
          .append('</div>')
          .append('<button class="mass-deals__create">' + t('create') + '</button>');

        this.render_template({
          caption: { html: '<span></span>' },
          render: $panel.prop('outerHTML')
        });

        loadPipelines();
        return true;
      },

      bind_actions: function () {
        var $root = $('.mass-deals');

        $root.on('click', '.mass-deals__create', function () { createMass(); });

        $root.on('change', '.mass-deals__pipeline', function () {
          pipelineId = $(this).val();
          loadStatuses(pipelineId);
        });

        $root.on('change', '.mass-deals__status', function () {
          statusId = $(this).val();
        });

        return true;
      },

      init: function () {
        // Периодически обновляем список выделенных контактов
        self._timer = setInterval(function () { refreshSelected(); }, 1200);
        refreshSelected();
        return true;
      },

      destroy: function () {
        if (self._timer) { clearInterval(self._timer); self._timer = null; }
        $panel = null;
        return true;
      },

      settings: function () { return true; },

      onSave: function () { return true; }
    };

    return this;
  };
});